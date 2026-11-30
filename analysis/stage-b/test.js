'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { joinData, resolveInputPaths } = require('./join');
const { generateAlcoholLabelsFile, buildLabelMap, annotateAlcohol } = require('./alcohol');
const { prepareScoredVideos, lovoEvaluate } = require('./fit');
const { runAllAndWriteResults } = require('./controls');
const { generateReport } = require('./tables');

function runTests() {
  const results = [];
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stageb-test-'));

  function record(name, fn) {
    try {
      const details = fn();
      results.push({ name, passed: true, details: String(details || 'OK') });
      console.log(`[PASS] ${name}: ${details}`);
    } catch (err) {
      results.push({ name, passed: false, details: err && err.message ? err.message : String(err) });
      console.error(`[FAIL] ${name}: ${err && err.message ? err.message : String(err)}`);
    }
  }

  // Test 1: join refuses sheet with one id removed, and key with altered hash
  record('Test 1: join refuses missing id and altered source_sha256', () => {
    const origPaths = resolveInputPaths();
    const scoresA = JSON.parse(fs.readFileSync(origPaths.scoresA, 'utf8'));
    const scoresAMissing = { ...scoresA, scores: scoresA.scores.slice(1) };
    const missingPath = path.join(tmpDir, 'scores-A-missing.json');
    fs.writeFileSync(missingPath, JSON.stringify(scoresAMissing), 'utf8');

    let missingErr = null;
    try {
      joinData({ scoresAPath: missingPath });
    } catch (e) {
      missingErr = e.message;
    }
    assert(missingErr && /Missing id/i.test(missingErr), `Expected Missing id error, got: ${missingErr}`);

    const keyA = JSON.parse(fs.readFileSync(origPaths.keyA, 'utf8'));
    const badHash = (keyA.source_sha256[0] === '0' ? '1' : '0') + keyA.source_sha256.slice(1);
    const badKeyPath = path.join(tmpDir, 'key-A-badhash.json');
    fs.writeFileSync(badKeyPath, JSON.stringify({ ...keyA, source_sha256: badHash }), 'utf8');

    let hashErr = null;
    try {
      joinData({ keyAPath: badKeyPath });
    } catch (e) {
      hashErr = e.message;
    }
    assert(hashErr && /SHA256 mismatch/i.test(hashErr), `Expected SHA256 mismatch error, got: ${hashErr}`);

    return `Missing-ID rejected ("${missingErr}"); altered hash rejected ("${hashErr}")`;
  });

  // Run pipeline once (into output directory) for Tests 2, 3, 4
  const run1 = runAllAndWriteResults({ outDir: __dirname });

  // Test 2: positive control recovers planted c and k inside their 95% CIs (and T2 passes)
  record('Test 2: positive control recovers planted c and k inside 95% CIs', () => {
    const p = run1.controlsSummary.positive;
    assert(p.c_recovered, `Planted c=${p.c_true} not in 95% CI [${p.c_ci[0]}, ${p.c_ci[1]}]`);
    assert(p.k_recovered, `Planted k=${p.k_true} not in 95% CI [${p.k_ci[0]}, ${p.k_ci[1]}]`);
    assert(p.t2_verdict === 'Supported', `Expected positive control T2=Supported, got ${p.t2_verdict}`);
    return `c=${p.c_est.toFixed(4)} CI=[${p.c_ci[0].toFixed(4)}, ${p.c_ci[1].toFixed(4)}] (true=${p.c_true}); k=${p.k_est.toFixed(4)} CI=[${p.k_ci[0].toFixed(4)}, ${p.k_ci[1].toFixed(4)}] (true=${p.k_true}); T2=${p.t2_verdict}`;
  });

  // Test 3: negative control and shuffle control fail T1 and T2
  record('Test 3: negative and shuffle controls fail T1 and T2', () => {
    const n = run1.controlsSummary.negative;
    const s = run1.controlsSummary.shuffle;
    assert(n.t1_verdict !== 'Supported', `Negative control unexpectedly passed T1: ${n.t1_verdict}`);
    assert(n.t2_verdict !== 'Supported', `Negative control unexpectedly passed T2: ${n.t2_verdict}`);
    assert(s.t1_verdict !== 'Supported', `Shuffle control unexpectedly passed T1: ${s.t1_verdict}`);
    assert(s.t2_verdict !== 'Supported', `Shuffle control unexpectedly passed T2: ${s.t2_verdict}`);
    return `Negative(T1=${n.t1_verdict}, T2=${n.t2_verdict}); Shuffle(T1=${s.t1_verdict}, T2=${s.t2_verdict})`;
  });

  // Test 4: Determinism — two runs produce byte-identical results.jsonl
  record('Test 4: determinism (byte-identical results.jsonl across two runs)', () => {
    const run2ResultsPath = path.join(tmpDir, 'results-run2.jsonl');
    const run2AlcoholPath = path.join(tmpDir, 'alcohol-run2.json');
    runAllAndWriteResults({
      outDir: tmpDir,
      resultsPath: run2ResultsPath,
      alcoholPath: run2AlcoholPath
    });
    const buf1 = fs.readFileSync(run1.resultsPath);
    const buf2 = fs.readFileSync(run2ResultsPath);
    assert(Buffer.compare(buf1, buf2) === 0, 'results.jsonl differed between two runs');
    return `Byte-identical (${buf1.length} bytes across 2 independent runs)`;
  });

  // Test 5: Leave-one-video-out never sees the held-out video while fitting
  record('Test 5: LOVO never sees held-out video while fitting', () => {
    const joined = joinData();
    const alcReport = generateAlcoholLabelsFile({ outPath: path.join(tmpDir, 'alc-lovo.json') });
    const annotated = annotateAlcohol(joined.videos, buildLabelMap(alcReport));
    const scoredVideos = prepareScoredVideos(annotated);

    let foldsChecked = 0;
    lovoEvaluate(scoredVideos, {
      onFoldHook(heldOut, trainVideos) {
        foldsChecked += 1;
        assert.strictEqual(
          trainVideos.length,
          scoredVideos.length - 1,
          `Fold ${heldOut.video_index}: trainVideos.length=${trainVideos.length}, expected ${scoredVideos.length - 1}`
        );
        for (const tv of trainVideos) {
          assert.notStrictEqual(
            tv.video_index,
            heldOut.video_index,
            `Fold ${heldOut.video_index}: held-out video found in trainVideos`
          );
          for (const r of tv.reactions) {
            assert.notStrictEqual(
              r.video_index,
              heldOut.video_index,
              `Fold ${heldOut.video_index}: held-out reaction found in training set`
            );
          }
        }
      }
    });
    assert(foldsChecked > 0, 'Expected at least 1 LOVO fold');
    return `Verified strict isolation across all ${foldsChecked} LOVO folds`;
  });

  // Clean up temp directory
  fs.rmSync(tmpDir, { recursive: true, force: true });

  const passedCount = results.filter((r) => r.passed).length;
  const summary = {
    passed_count: passedCount,
    total_count: results.length,
    all_passed: passedCount === results.length,
    tests: results
  };

  const testResultsPath = path.join(__dirname, 'test-results.json');
  fs.writeFileSync(testResultsPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');

  // Generate REPORT.md after tests so Section 7 includes measured test output
  generateReport({
    resultsPath: path.join(__dirname, 'results.jsonl'),
    reportPath: path.join(__dirname, 'REPORT.md'),
    testResultsPath
  });

  console.log(`\nSummary: ${passedCount}/${results.length} tests passed.`);
  if (!summary.all_passed) {
    process.exitCode = 1;
  }
}

if (require.main === module) {
  runTests();
}
