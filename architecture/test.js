'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { sha256File, resolvePhase2Paths, readResultsJsonl, extractParams } = require('./params');
const { createRng, randNormal, loadParams, createMachine, step, halt, runProgram, runSession } = require('./sim');

const N_SESSIONS_TEST2 = 10000;
const N_BOOT_TEST2 = 200;

function quantile(sortedArr, q) {
  if (sortedArr.length === 0) return null;
  const pos = (sortedArr.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (base + 1 < sortedArr.length) {
    return sortedArr[base] + rest * (sortedArr[base + 1] - sortedArr[base]);
  }
  return sortedArr[base];
}

function ci95(values) {
  const arr = values.filter((x) => Number.isFinite(x)).slice().sort((a, b) => a - b);
  if (arr.length === 0) return [null, null];
  return [quantile(arr, 0.025), quantile(arr, 0.975)];
}

function sampleSd(values) {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const ss = values.reduce((acc, x) => acc + (x - mean) * (x - mean), 0);
  return Math.sqrt(ss / (n - 1));
}

function m0ResidualSd(videos, m0) {
  const totalN = videos.reduce((acc, v) => acc + v.scores.length, 0);
  return Math.sqrt(m0.sse / totalN);
}

function pooledWithinSessionSd(videos) {
  let sse = 0;
  let df = 0;
  for (const v of videos) {
    const m = v.scores.length;
    if (m < 2) continue;
    let sum = 0;
    for (let i = 0; i < m; i++) sum += v.scores[i];
    const mean = sum / m;
    for (let i = 0; i < m; i++) sse += (v.scores[i] - mean) * (v.scores[i] - mean);
    df += m - 1;
  }
  return Math.sqrt(sse / df);
}

/**
 * Load real Phase 2 scored videos via unmodified Stage B code.
 */
function loadRealScoredVideos(paths) {
  const { joinData } = require(paths.joinJs);
  const { labelAllItems, buildLabelMap, annotateAlcohol } = require(paths.alcoholJs);
  const { prepareScoredVideos } = require(paths.fitJs);

  const joined = joinData({
    reactionsPath: paths.reactions,
    scoresAPath: paths.scoresA,
    scoresBPath: paths.scoresB,
    keyAPath: paths.keyA,
    keyBPath: paths.keyB
  });
  const reactionsData = JSON.parse(fs.readFileSync(paths.reactions, 'utf8'));
  const alcReport = labelAllItems(reactionsData);
  const annotated = annotateAlcohol(joined.videos, buildLabelMap(alcReport));
  return prepareScoredVideos(annotated);
}

/**
 * Convert simulated session outputs into the video structure expected by Stage B fit.js.
 */
function toStageBVideo(videoIndex, nsArray, outputs) {
  const m = outputs.length;
  const ns = new Float64Array(m);
  const alcs = new Float64Array(m);
  const scores = new Float64Array(m);
  const palates = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    ns[i] = nsArray[i];
    alcs[i] = 0;
    scores[i] = outputs[i];
    palates[i] = 0;
  }
  return {
    video_index: videoIndex,
    scored_reactions: m,
    eligible_lovo: m >= 3,
    ns,
    alcs,
    scores,
    palates
  };
}

/**
 * Test 0: Determinism and minimal machine invariants.
 */
function runDeterminismAndInvariantsTest(paramsPath) {
  const params = loadParams(paramsPath);
  const seed = 20261129;

  // Byte-identical API output
  const runA = JSON.stringify(runSession(params, seed, 12));
  const runB = JSON.stringify(runSession(params, seed, 12));
  const apiIdentical = runA === runB;

  // Byte-identical CLI stdout
  const cliA = execFileSync(process.execPath, [
    path.join(__dirname, 'sim.js'),
    '--seed',
    String(seed),
    '--steps',
    '12',
    '--params',
    paramsPath
  ]);
  const cliB = execFileSync(process.execPath, [
    path.join(__dirname, 'sim.js'),
    '--seed',
    String(seed),
    '--steps',
    '12',
    '--params',
    paramsPath
  ]);
  const cliIdentical = Buffer.compare(cliA, cliB) === 0;
  const cliSha256 = crypto.createHash('sha256').update(cliA).digest('hex');

  // Assessment immutability across steps
  const m = createMachine(params, seed);
  const initialAssessment = m.assessment;
  for (let i = 0; i < 20; i++) step(m);
  const assessmentImmutable = Object.is(m.assessment, initialAssessment);

  // Explicit halt enforcement
  halt(m);
  let stepAfterHaltRejected = false;
  try {
    step(m);
  } catch (_) {
    stepAfterHaltRejected = true;
  }

  let missingHaltRejected = false;
  try {
    runProgram(params, seed, ['STEP', 'STEP']);
  } catch (_) {
    missingHaltRejected = true;
  }

  const passed =
    apiIdentical && cliIdentical && assessmentImmutable && stepAfterHaltRejected && missingHaltRejected;

  return {
    name: 'Determinism & Machine Invariants',
    passed,
    api_byte_identical: apiIdentical,
    cli_byte_identical: cliIdentical,
    cli_stdout_sha256: cliSha256,
    assessment_immutable: assessmentImmutable,
    step_after_halt_rejected: stepAfterHaltRejected,
    missing_halt_rejected: missingHaltRejected
  };
}

/**
 * Test 1: Data fidelity against Phase 2 CIs.
 * Simulate as many sessions as the data has (31), with the same step counts/n schedules,
 * and verify starting levels (mu_a, sigma_a), within-session spread, and slope b
 * each fall inside the Phase 2 95% CIs.
 */
function runTest1DataFidelity(params, paths, realScored) {
  const fit = require(paths.fitJs);
  const { modelsReal } = readResultsJsonl(paths.results);

  // Compute Phase 2 95% video-level bootstrap CIs (exact same RNG seed & B=2000 as fit.js:bootstrapParameters)
  const rngBoot = fit.createRng(fit.SEED + 17);
  const nV = realScored.length;
  const muABoot = new Array(fit.N_BOOTSTRAPS);
  const sigmaABoot = new Array(fit.N_BOOTSTRAPS);
  const m0ResSdBoot = new Array(fit.N_BOOTSTRAPS);
  const withinSdBoot = new Array(fit.N_BOOTSTRAPS);
  const bBoot = new Array(fit.N_BOOTSTRAPS);

  const sample = new Array(nV);
  for (let r = 0; r < fit.N_BOOTSTRAPS; r++) {
    for (let i = 0; i < nV; i++) {
      sample[i] = realScored[Math.floor(rngBoot() * nV)];
    }
    const m0 = fit.fitM0(sample);
    const m2 = fit.fitM2(sample);
    muABoot[r] = m0.mu_a;
    sigmaABoot[r] = sampleSd(Array.from(m0.a_video.values()));
    m0ResSdBoot[r] = m0ResidualSd(sample, m0);
    withinSdBoot[r] = pooledWithinSessionSd(sample);
    bBoot[r] = m2.b;
  }

  const phase2Cis = {
    mu_a: ci95(muABoot),
    sigma_a: ci95(sigmaABoot),
    m0_residual_sd: ci95(m0ResSdBoot),
    within_session_sd: ci95(withinSdBoot),
    slope_b: modelsReal.data.models.M2.b_ci
  };

  // Sanity-check that our bootstrap b CI reproduces results.jsonl's M2.b_ci
  const refitBCi = ci95(bBoot);
  const bCiMatchesResults =
    Math.abs(refitBCi[0] - phase2Cis.slope_b[0]) < 1e-12 &&
    Math.abs(refitBCi[1] - phase2Cis.slope_b[1]) < 1e-12;

  // Simulate 31 sessions with the exact same step schedules as the 31 real videos,
  // using deterministic independent per-session seeds drawn from fit.SEED.
  const seedRng = fit.createRng(fit.SEED);
  const simVideos = realScored.map((v, idx) => {
    const sessionSeed = Math.floor(seedRng() * 0x100000000) >>> 0;
    const res = runSession(params, sessionSeed, v.ns.length);
    return toStageBVideo(idx, v.ns, res.outputs);
  });

  const simM0 = fit.fitM0(simVideos);
  const simM2 = fit.fitM2(simVideos);

  const simStats = {
    mu_a: simM0.mu_a,
    sigma_a: sampleSd(Array.from(simM0.a_video.values())),
    m0_residual_sd: m0ResidualSd(simVideos, simM0),
    within_session_sd: pooledWithinSessionSd(simVideos),
    slope_b: simM2.b
  };

  const inCi = (val, ci) => val >= ci[0] && val <= ci[1];
  const checks = {
    mu_a_in_ci: inCi(simStats.mu_a, phase2Cis.mu_a),
    sigma_a_in_ci: inCi(simStats.sigma_a, phase2Cis.sigma_a),
    m0_residual_sd_in_ci: inCi(simStats.m0_residual_sd, phase2Cis.m0_residual_sd),
    within_session_sd_in_ci: inCi(simStats.within_session_sd, phase2Cis.within_session_sd),
    slope_b_in_ci: inCi(simStats.slope_b, phase2Cis.slope_b),
    b_ci_matches_results_jsonl: bCiMatchesResults
  };

  const passed = Object.values(checks).every(Boolean);

  return {
    name: 'Test 1: Data Fidelity Against Phase 2 CIs',
    passed,
    n_sessions: simVideos.length,
    n_steps_total: simVideos.reduce((acc, v) => acc + v.scores.length, 0),
    phase2_95ci: phase2Cis,
    simulated: simStats,
    checks
  };
}

/**
 * Shared Test 2 evaluator using unmodified Stage B fit.js (fitM2 and fitM3)
 * over N_SESSIONS_TEST2 = 10,000 sessions.
 * Pass condition per PREREGISTRATION-PHASE3.md:
 *   - M2 fitted slope b 95% CI includes 0
 *   - M3 k is not significantly above 0 (95% CI lower bound <= 1e-6, matching fit.js line 1032)
 */
function evaluateNoHiddenConvergence(videos, fit, bootSeed) {
  const m2Full = fit.fitM2(videos);
  const m3Full = fit.fitM3(videos);

  const rng = fit.createRng(bootSeed);
  const nV = videos.length;
  const bBoot = new Array(N_BOOT_TEST2);
  const kBoot = new Array(N_BOOT_TEST2);
  const sample = new Array(nV);

  for (let r = 0; r < N_BOOT_TEST2; r++) {
    for (let i = 0; i < nV; i++) {
      sample[i] = videos[Math.floor(rng() * nV)];
    }
    bBoot[r] = fit.fitM2(sample).b;
    kBoot[r] = fit.fitM3(sample).k;
  }

  const bCi = ci95(bBoot);
  const kCi = ci95(kBoot);

  const slopeCiIncludes0 = bCi[0] <= 0 && bCi[1] >= 0;
  // Exact same threshold as Stage B fit.js (line 1032: condKCiExcludes0 = paramCis.k_M3[0] > 1e-6)
  const kNotSignificantlyAbove0 = kCi[0] <= 1e-6;

  return {
    passed: slopeCiIncludes0 && kNotSignificantlyAbove0,
    n_sessions: nV,
    n_bootstraps: N_BOOT_TEST2,
    M2_b: m2Full.b,
    M2_b_ci: bCi,
    M3_k: m3Full.k,
    M3_k_ci: kCi,
    M3_c: m3Full.c,
    checks: {
      slope_ci_includes_0: slopeCiIncludes0,
      k_not_significantly_above_0: kNotSignificantlyAbove0
    }
  };
}

/**
 * Test 2: No hidden convergence over 10,000 simulated sessions from sim.js.
 */
function runTest2NoHiddenConvergence(params, paths, realScored) {
  const fit = require(paths.fitJs);
  const nReal = realScored.length;
  const simVideos = new Array(N_SESSIONS_TEST2);
  const seedRng = fit.createRng(fit.SEED + 100000);

  for (let i = 0; i < N_SESSIONS_TEST2; i++) {
    const template = realScored[i % nReal];
    const sessionSeed = Math.floor(seedRng() * 0x100000000) >>> 0;
    const res = runSession(params, sessionSeed, template.ns.length);
    simVideos[i] = toStageBVideo(i, template.ns, res.outputs);
  }

  const evalRes = evaluateNoHiddenConvergence(simVideos, fit, fit.SEED + 777);
  return {
    name: 'Test 2: No Hidden Convergence (10,000 Sessions)',
    ...evalRes
  };
}

/**
 * Test 3: Positive control — deliberately broken build with a convergence term added.
 * This broken build is strictly a test fixture and MUST FAIL Test 2.
 */
function runTest3PositiveControl(params, paths, realScored) {
  const fit = require(paths.fitJs);
  const nReal = realScored.length;
  const brokenParams = { c_broken: 2.0, k_broken: 0.25 };
  const c = params.constants;
  const brokenVideos = new Array(N_SESSIONS_TEST2);
  const seedRng = fit.createRng(fit.SEED + 200000);

  for (let i = 0; i < N_SESSIONS_TEST2; i++) {
    const template = realScored[i % nReal];
    const sessionSeed = Math.floor(seedRng() * 0x100000000) >>> 0;
    const rng = createRng(sessionSeed);
    const assessment = c.mu_a + c.sigma_a * randNormal(rng);
    const outputs = new Array(template.ns.length);
    for (let j = 0; j < template.ns.length; j++) {
      const n = template.ns[j];
      // Deliberately forbidden convergence term: pulls assessment toward c_broken at rate k_broken
      const mean = brokenParams.c_broken - (brokenParams.c_broken - assessment) * Math.exp(-brokenParams.k_broken * n);
      outputs[j] = mean + c.noise_sd * randNormal(rng);
    }
    brokenVideos[i] = toStageBVideo(i, template.ns, outputs);
  }

  const evalRes = evaluateNoHiddenConvergence(brokenVideos, fit, fit.SEED + 888);
  const brokenFailedTest2 = evalRes.passed === false;

  return {
    name: 'Test 3: Positive Control (Broken Converging Build Must Fail Test 2)',
    passed: brokenFailedTest2,
    broken_params: brokenParams,
    broken_build_test2_result: evalRes,
    broken_failed_test2_as_required: brokenFailedTest2
  };
}

/**
 * Test 4: Provenance of every constant.
 * Every constant in params.json must trace back to results.jsonl and Stage B hashes,
 * match an independent re-extraction, and never be hard-coded in sim.js.
 */
function runTest4Provenance(paramsPath, paths) {
  const stored = loadParams(paramsPath);
  const { modelsReal } = readResultsJsonl(paths.results);

  // 1. Verify every source file hash in params.json matches disk
  const diskHashes = {
    'results.jsonl': sha256File(paths.results),
    'join.js': sha256File(paths.joinJs),
    'alcohol.js': sha256File(paths.alcoholJs),
    'fit.js': sha256File(paths.fitJs),
    'controls.js': sha256File(paths.controlsJs),
    'reactions.json': sha256File(paths.reactions),
    'scores-A.json': sha256File(paths.scoresA),
    'scores-B.json': sha256File(paths.scoresB),
    'key-A.json': sha256File(paths.keyA),
    'key-B.json': sha256File(paths.keyB)
  };

  const storedHashes = (stored.provenance && stored.provenance.source_sha256) || {};
  const allDiskHashesMatchParams = Object.entries(diskHashes).every(
    ([f, h]) => storedHashes[f] === h
  );

  // 2. Verify attached Stage B files match hashes recorded inside results.jsonl
  const codeMatchResults = ['join.js', 'alcohol.js', 'fit.js', 'controls.js'].every(
    (f) => modelsReal.code_sha256[f] === diskHashes[f]
  );
  const inputMatchResults = ['reactions.json', 'scores-A.json', 'scores-B.json', 'key-A.json', 'key-B.json'].every(
    (f) => modelsReal.input_sha256[f] === diskHashes[f]
  );

  // 3. Re-extract constants directly via params.js and verify exact equality
  const fresh = extractParams({
    resultsPath: paths.results,
    joinJsPath: paths.joinJs,
    alcoholJsPath: paths.alcoholJs,
    fitJsPath: paths.fitJs,
    controlsJsPath: paths.controlsJs,
    reactionsPath: paths.reactions,
    scoresAPath: paths.scoresA,
    scoresBPath: paths.scoresB,
    keyAPath: paths.keyA,
    keyBPath: paths.keyB
  });

  const constantsMatchRefit =
    stored.constants.mu_a === fresh.constants.mu_a &&
    stored.constants.sigma_a === fresh.constants.sigma_a &&
    stored.constants.noise_sd === fresh.constants.noise_sd;

  // 4. Verify sim.js contains no hard-coded literal of any parameter constant
  const simSrc = fs.readFileSync(path.join(__dirname, 'sim.js'), 'utf8');
  const noHardcodedConstantsInSim = [
    String(stored.constants.mu_a).slice(0, 7),
    String(stored.constants.sigma_a).slice(0, 7),
    String(stored.constants.noise_sd).slice(0, 7)
  ].every((prefix) => !simSrc.includes(prefix));

  const passed =
    allDiskHashesMatchParams &&
    codeMatchResults &&
    inputMatchResults &&
    constantsMatchRefit &&
    noHardcodedConstantsInSim;

  return {
    name: 'Test 4: Provenance of Every Constant',
    passed,
    results_jsonl_sha256: diskHashes['results.jsonl'],
    constants: stored.constants,
    checks: {
      all_disk_hashes_match_params_json: allDiskHashesMatchParams,
      stage_b_code_hashes_match_results_jsonl: codeMatchResults,
      phase2_input_hashes_match_results_jsonl: inputMatchResults,
      constants_match_fresh_extraction: constantsMatchRefit,
      no_hardcoded_constants_in_sim_js: noHardcodedConstantsInSim
    }
  };
}

function main() {
  const args = process.argv.slice(2);
  let phase2Dir = process.env.PHASE2_DIR || null;
  let paramsPath = path.join(__dirname, 'params.json');

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--phase2-dir' && args[i + 1]) phase2Dir = args[++i];
    else if (args[i] === '--params' && args[i + 1]) paramsPath = args[++i];
  }

  const paths = resolvePhase2Paths({ phase2Dir });
  const params = loadParams(paramsPath);
  const realScored = loadRealScoredVideos(paths);

  const t0 = runDeterminismAndInvariantsTest(paramsPath);
  const t1 = runTest1DataFidelity(params, paths, realScored);
  const t2 = runTest2NoHiddenConvergence(params, paths, realScored);
  const t3 = runTest3PositiveControl(params, paths, realScored);
  const t4 = runTest4Provenance(paramsPath, paths);

  const allPassed = t0.passed && t1.passed && t2.passed && t3.passed && t4.passed;
  const summary = {
    all_passed: allPassed,
    tests: {
      determinism_and_invariants: t0,
      test1_data_fidelity: t1,
      test2_no_hidden_convergence: t2,
      test3_positive_control: t3,
      test4_provenance: t4
    }
  };

  process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
  process.exit(allPassed ? 0 : 1);
}

if (require.main === module) {
  main();
}
