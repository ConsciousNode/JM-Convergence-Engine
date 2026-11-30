'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * Compute SHA-256 hex digest of a file on disk.
 */
function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/**
 * Resolve a file across candidate directories without modifying any Phase 2 files.
 */
function findFirstExisting(filename, searchDirs) {
  for (const dir of searchDirs) {
    if (!dir) continue;
    const candidate = path.resolve(dir, filename);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

/**
 * Resolve all attached Phase 2 files (results.jsonl, Stage B code, data, scoring).
 */
function resolvePhase2Paths(opts = {}) {
  const envDir = opts.phase2Dir || process.env.PHASE2_DIR || null;
  const cwd = process.cwd();
  const baseDirs = [
    envDir,
    __dirname,
    cwd,
    path.join(__dirname, 'work'),
    path.join(cwd, 'work'),
    path.resolve(__dirname, '..'),
    path.resolve(cwd, '..')
  ].filter(Boolean);

  const stageBDirs = [];
  const dataDirs = [];
  const scoringDirs = [];

  for (const b of baseDirs) {
    stageBDirs.push(b, path.join(b, 'analysis', 'stage-b'), path.join(b, 'stage-b'));
    dataDirs.push(b, path.join(b, 'data'));
    scoringDirs.push(b, path.join(b, 'analysis', 'scoring'), path.join(b, 'scoring'));
  }

  const paths = {
    results: opts.resultsPath || findFirstExisting('results.jsonl', stageBDirs),
    joinJs: opts.joinJsPath || findFirstExisting('join.js', stageBDirs),
    alcoholJs: opts.alcoholJsPath || findFirstExisting('alcohol.js', stageBDirs),
    fitJs: opts.fitJsPath || findFirstExisting('fit.js', stageBDirs),
    controlsJs: opts.controlsJsPath || findFirstExisting('controls.js', stageBDirs),
    reactions: opts.reactionsPath || findFirstExisting('reactions.json', dataDirs),
    scoresA: opts.scoresAPath || findFirstExisting('scores-A.json', scoringDirs),
    scoresB: opts.scoresBPath || findFirstExisting('scores-B.json', scoringDirs),
    keyA: opts.keyAPath || findFirstExisting('key-A.json', scoringDirs),
    keyB: opts.keyBPath || findFirstExisting('key-B.json', scoringDirs)
  };

  for (const [label, p] of Object.entries(paths)) {
    if (!p) {
      throw new Error(
        `Could not locate required Phase 2 file for "${label}". Set PHASE2_DIR or pass explicit paths.`
      );
    }
  }
  return paths;
}

/**
 * Parse results.jsonl and return the models_real record.
 */
function readResultsJsonl(resultsPath) {
  const raw = fs.readFileSync(resultsPath, 'utf8').trim();
  const records = raw.split('\n').map((line) => JSON.parse(line));
  const modelsReal = records.find((r) => r.type === 'models_real');
  if (!modelsReal) {
    throw new Error('results.jsonl is missing a "models_real" record.');
  }
  return { records, modelsReal };
}

/**
 * One-way random-effects ANOVA variance components on scored videos:
 *   y_{v,i} = a_v + eps_{v,i},  a_v ~ (mu_a, sigma_a^2),  eps_{v,i} ~ (0, noise_sd^2).
 * Unbiased for unbalanced group sizes n_v (avoids double-shrinkage and N vs N-V bias).
 */
function computeRandomEffectsVarianceComponents(scoredVideos) {
  const k = scoredVideos.length;
  let totalN = 0;
  let grandSum = 0;
  for (const v of scoredVideos) {
    totalN += v.scores.length;
    for (let i = 0; i < v.scores.length; i++) grandSum += v.scores[i];
  }
  const grandMean = grandSum / totalN;

  let ssWithin = 0;
  let ssBetween = 0;
  let sumNi2 = 0;

  for (const v of scoredVideos) {
    const m = v.scores.length;
    let sum = 0;
    for (let i = 0; i < m; i++) sum += v.scores[i];
    const mean = sum / m;
    for (let i = 0; i < m; i++) {
      const d = v.scores[i] - mean;
      ssWithin += d * d;
    }
    const db = mean - grandMean;
    ssBetween += m * db * db;
    sumNi2 += m * m;
  }

  const msWithin = ssWithin / (totalN - k);
  const msBetween = ssBetween / (k - 1);
  const n0 = (totalN - sumNi2 / totalN) / (k - 1);
  const varBetween = Math.max(0, (msBetween - msWithin) / n0);

  return {
    sigma_a: Math.sqrt(varBetween),
    noise_sd: Math.sqrt(msWithin),
    ms_between: msBetween,
    ms_within: msWithin,
    n0
  };
}

/**
 * Extract all architecture constants from results.jsonl and the unmodified Stage B refit.
 * No constant is typed in by hand.
 */
function extractParams(opts = {}) {
  const paths = resolvePhase2Paths(opts);
  const { modelsReal } = readResultsJsonl(paths.results);

  const sourceHashes = {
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

  // Verify attached Stage B code and input files match the hashes recorded in results.jsonl
  const recordedCode = modelsReal.code_sha256 || {};
  const recordedInput = modelsReal.input_sha256 || {};
  for (const f of ['join.js', 'alcohol.js', 'fit.js', 'controls.js']) {
    if (recordedCode[f] && recordedCode[f] !== sourceHashes[f]) {
      throw new Error(`SHA-256 mismatch for ${f}: file=${sourceHashes[f]}, results.jsonl=${recordedCode[f]}`);
    }
  }
  for (const f of ['reactions.json', 'scores-A.json', 'scores-B.json', 'key-A.json', 'key-B.json']) {
    if (recordedInput[f] && recordedInput[f] !== sourceHashes[f]) {
      throw new Error(`SHA-256 mismatch for ${f}: file=${sourceHashes[f]}, results.jsonl=${recordedInput[f]}`);
    }
  }

  // Load unmodified Stage B modules
  const { joinData } = require(paths.joinJs);
  const { labelAllItems, buildLabelMap, annotateAlcohol } = require(paths.alcoholJs);
  const { prepareScoredVideos, fitM0 } = require(paths.fitJs);

  // Refit M0 on the attached Phase 2 data without writing any files into Phase 2 directories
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
  const scored = prepareScoredVideos(annotated);

  const m0Refit = fitM0(scored);
  const m0Recorded = modelsReal.data.models.M0;
  const nReactionsTotal = modelsReal.data.n_reactions_total;
  const nVideosTotal = modelsReal.data.n_videos_total;

  // Cross-check refit against results.jsonl
  if (Math.abs(m0Refit.mu_a - m0Recorded.mu_a) > 1e-12) {
    throw new Error(`M0 mu_a refit (${m0Refit.mu_a}) does not match results.jsonl (${m0Recorded.mu_a}).`);
  }
  if (Math.abs(m0Refit.sse - m0Recorded.sse) > 1e-9) {
    throw new Error(`M0 sse refit (${m0Refit.sse}) does not match results.jsonl (${m0Recorded.sse}).`);
  }
  if (scored.length !== nVideosTotal) {
    throw new Error(`Scored video count (${scored.length}) does not match results.jsonl (${nVideosTotal}).`);
  }

  // 1. Pooled per-session starting level mean (mu_a) from M0 in results.jsonl
  const muA = m0Recorded.mu_a;

  // 2 & 3. Unbiased between-session spread (sigma_a) and within-session noise SD (noise_sd)
  // via one-way random-effects ANOVA on the Stage B joined data.
  const vc = computeRandomEffectsVarianceComponents(scored);

  return {
    constants: {
      mu_a: muA,
      sigma_a: vc.sigma_a,
      noise_sd: vc.noise_sd
    },
    derivation: {
      mu_a: 'results.jsonl -> models_real.data.models.M0.mu_a (cross-checked against fit.js:fitM0)',
      sigma_a: 'unbiased one-way random-effects ANOVA between-video SD sqrt((MS_between - MS_within) / n0) on Stage B joined scored videos',
      noise_sd: 'unbiased one-way random-effects ANOVA within-video SD sqrt(MS_within) on Stage B joined scored videos'
    },
    phase2_reference: {
      n_videos_total: nVideosTotal,
      n_reactions_total: nReactionsTotal,
      M0_mu_a: m0Recorded.mu_a,
      M0_sse: m0Recorded.sse,
      M0_residual_sd_raw: Math.sqrt(m0Recorded.sse / nReactionsTotal),
      M2_b: modelsReal.data.models.M2.b,
      M2_b_ci: modelsReal.data.models.M2.b_ci,
      M3_k: modelsReal.data.models.M3.k,
      M3_k_ci: modelsReal.data.models.M3.k_ci,
      residual_sd_M3: modelsReal.data.residual_sd_M3
    },
    provenance: {
      source_sha256: sourceHashes,
      results_jsonl_code_sha256: recordedCode,
      results_jsonl_input_sha256: recordedInput
    }
  };
}

/**
 * Extract parameters and write deterministic params.json.
 */
function writeParams(opts = {}) {
  const outPath = opts.outPath || path.join(__dirname, 'params.json');
  const payload = extractParams(opts);
  const json = JSON.stringify(payload, null, 2) + '\n';
  fs.writeFileSync(outPath, json, 'utf8');
  return { outPath, payload };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const opts = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--phase2-dir' && args[i + 1]) opts.phase2Dir = args[++i];
    else if (args[i] === '--out' && args[i + 1]) opts.outPath = args[++i];
  }
  const { outPath, payload } = writeParams(opts);
  process.stdout.write(
    JSON.stringify(
      {
        written: path.basename(outPath),
        constants: payload.constants,
        results_jsonl_sha256: payload.provenance.source_sha256['results.jsonl']
      },
      null,
      2
    ) + '\n'
  );
}

module.exports = {
  sha256File,
  resolvePhase2Paths,
  readResultsJsonl,
  computeRandomEffectsVarianceComponents,
  extractParams,
  writeParams
};
