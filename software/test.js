'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sim = require('../architecture/sim.js');
const dullsville = require('./dullsville.js');
const bostin = require('./bostin.js');

const REPO_ROOT = path.join(__dirname, '..');
const ROOT = __dirname;
const PARAMS_PATH = path.join(REPO_ROOT, 'architecture', 'params.json');
const VERBATIM_PATH = path.join(REPO_ROOT, 'data', 'verbatim_highlights.md');
const EXAMPLES_DIR = path.join(ROOT, 'examples');
const DISPLAY_PATH = path.join(ROOT, 'display.html');

const EXPECTED_IMMUTABLE_SHA256 = Object.freeze({
  'architecture/sim.js': '44f9755ad0606984035867153427ba903978e1355cbb8ca41f05eb7ed2be2d8b',
  'architecture/params.json': '27e5008df0b7e9ef34bb29f48ef92779f741afd25b4d358fd3258cf578723997',
  'architecture/SPEC.md': '4ed6dc8cc61c2b991d00b24a2d1a8d1f33715a2d6319cff12c69c12171e08738',
  'data/verbatim_highlights.md': 'f66b7095c874dd8dcaea1fd191742ca492d827d406c7f81cbdd9482c745859a2',
  'PREREGISTRATION-PHASE4.md': '725852ff8d462486a2bb7775ed2992d011a79a80f633a874d629f2bc5107cf34',
  'PHASE2-CONCLUSION.md': '51cab4e879d29602b8db242f8ce2a63675d6f3c17a7b782ec5bf9e2ce290c088'
});

const ALLOWED_OPS = new Set(['STEP', 'REPEAT', 'HALT']);

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function validateEmittedProgram(program) {
  if (!Array.isArray(program) || program.length === 0) {
    throw new Error('Emitted program must be a non-empty array.');
  }
  for (let i = 0; i < program.length; i++) {
    const instr = program[i];
    if (typeof instr === 'string') {
      if (instr !== 'STEP' && instr !== 'HALT') {
        throw new Error(`Disallowed string instruction at pc=${i}: ${JSON.stringify(instr)}`);
      }
    } else if (instr && typeof instr === 'object') {
      const keys = Object.keys(instr).sort();
      if (!ALLOWED_OPS.has(instr.op)) {
        throw new Error(`Disallowed opcode at pc=${i}: ${JSON.stringify(instr.op)}`);
      }
      if (instr.op === 'REPEAT') {
        assert.deepStrictEqual(
          keys,
          ['body', 'count', 'op'],
          `Unexpected keys in REPEAT instruction at pc=${i}: ${keys.join(', ')}`
        );
        if (!Number.isInteger(instr.count) || instr.count < 0) {
          throw new Error(`Invalid REPEAT count at pc=${i}: ${instr.count}`);
        }
        if (instr.body !== 'STEP') {
          throw new Error(`Invalid REPEAT body at pc=${i}: ${instr.body}`);
        }
      } else {
        assert.deepStrictEqual(
          keys,
          ['op'],
          `Unexpected keys in ${instr.op} instruction at pc=${i}: ${keys.join(', ')}`
        );
      }
    } else {
      throw new Error(`Malformed instruction at pc=${i}: ${JSON.stringify(instr)}`);
    }
  }
  return true;
}

/**
 * Static scan of assembler/compiler source code to confirm it only emits STEP, REPEAT, HALT
 * and does not introduce unauthorized randomness or state mutation.
 */
function staticScanToolchainSource(source, filename) {
  const issues = [];

  // 1. Inspect every `program.push(...)` call in source.
  const pushRegex = /program\.push\(([^)]+)\)/g;
  let m;
  while ((m = pushRegex.exec(source)) !== null) {
    const arg = m[1].trim();
    const isStep = arg === "'STEP'" || arg === '"STEP"';
    const isHalt = arg === "'HALT'" || arg === '"HALT"';
    const isRepeat = /^\{\s*op:\s*['"]REPEAT['"],\s*count\b.*body:\s*['"]STEP['"]\s*\}$/.test(arg);
    if (!isStep && !isHalt && !isRepeat) {
      issues.push(`${filename}: disallowed program.push(${arg})`);
    }
  }

  // 2. Inspect any object literal `{ op: '...' }` in source.
  const opLiteralRegex = /\bop\s*:\s*['"]([^'"]+)['"]/g;
  while ((m = opLiteralRegex.exec(source)) !== null) {
    if (!ALLOWED_OPS.has(m[1])) {
      issues.push(`${filename}: disallowed op literal "${m[1]}"`);
    }
  }

  // 3. Disallow Math.random or direct sim internal mutation.
  if (/\bMath\.random\b/.test(source)) {
    issues.push(`${filename}: uses Math.random`);
  }
  if (/\bsim\.(createMachine|step|halt)\b/.test(source)) {
    issues.push(`${filename}: bypasses sim.runProgram by calling sim internals`);
  }

  return issues;
}

/**
 * Honest-names scanner per PREREGISTRATION-PHASE4.md Test 3.
 * Rejects any user-facing string containing "converge", "warm", "lovely", "attractor", or "drift"
 * (and checks "converg" broadly to catch "convergence" too), allowing ONLY the machine's
 * historical name ("JM Convergence Engine") when paired with its Phase 2 non-convergence disclaimer.
 */
const ALWAYS_BANNED_RE = /\b(warm\w*|lovely|attractor\w*|drift\w*)\b/i;
const CONVERG_RE = /converg\w*/i;

function scanTextForDishonestNames(text, filename) {
  const violations = [];
  const lines = text.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;

    const alwaysMatch = line.match(ALWAYS_BANNED_RE);
    if (alwaysMatch) {
      violations.push(`${filename}:${lineNum}: banned term "${alwaysMatch[0]}"`);
    }

    if (CONVERG_RE.test(line)) {
      const hasHistoricalName = /JM Convergence Engine/.test(line);
      const hasDisclaimer = /does not converge|historical/i.test(line);
      if (!(hasHistoricalName && hasDisclaimer)) {
        violations.push(`${filename}:${lineNum}: unexempted "converg*" occurrence: ${line.trim()}`);
      }
    }
  }

  return violations;
}

function runTest(name, fn) {
  try {
    const detail = fn();
    console.log(`[PASS] ${name}${detail ? ' — ' + detail : ''}`);
    return { name, passed: true, detail: detail || '' };
  } catch (err) {
    console.error(`[FAIL] ${name} — ${err.message}`);
    return { name, passed: false, detail: err.message };
  }
}

const results = [];

// ---------------------------------------------------------------------------
// Test 1: Equivalence & Determinism
// ---------------------------------------------------------------------------
results.push(
  runTest('Test 1: Equivalence & Determinism', () => {
    const params = sim.loadParams(PARAMS_PATH);
    const exampleNames = ['single_tasting', 'flight_of_seven', 'two_rounds'];

    for (const ex of exampleNames) {
      const expectedPath = path.join(EXAMPLES_DIR, `${ex}.expected.json`);
      const dullsvillePath = path.join(EXAMPLES_DIR, `${ex}.dullsville`);
      const bostinPath = path.join(EXAMPLES_DIR, `${ex}.bostin`);

      const expectedSpec = JSON.parse(fs.readFileSync(expectedPath, 'utf8'));
      const dSrc = fs.readFileSync(dullsvillePath, 'utf8');
      const bSrc = fs.readFileSync(bostinPath, 'utf8');

      const direct = sim.runProgram(params, expectedSpec.seed, expectedSpec.reference_program);
      const viaDullsville = dullsville.runDullsville(dSrc, params, expectedSpec.seed);
      const viaBostin = bostin.runBostin(bSrc, params, expectedSpec.seed);
      const viaBostinRepeat = bostin.runBostin(bSrc, params, expectedSpec.seed);

      const bExpected = Buffer.from(JSON.stringify(expectedSpec.expected_result), 'utf8');
      const bDirect = Buffer.from(JSON.stringify(direct), 'utf8');
      const bDullsville = Buffer.from(JSON.stringify(viaDullsville), 'utf8');
      const bBostin = Buffer.from(JSON.stringify(viaBostin), 'utf8');
      const bBostinRepeat = Buffer.from(JSON.stringify(viaBostinRepeat), 'utf8');

      assert.strictEqual(Buffer.compare(bDirect, bExpected), 0, `${ex}: direct != expected`);
      assert.strictEqual(Buffer.compare(bDullsville, bDirect), 0, `${ex}: dullsville != direct`);
      assert.strictEqual(Buffer.compare(bBostin, bDirect), 0, `${ex}: bostin != direct`);
      assert.strictEqual(Buffer.compare(bBostinRepeat, bBostin), 0, `${ex}: non-deterministic`);
    }

    // Missing HALT must fail with the exact preregistered phrase.
    assert.throws(
      () => dullsville.assemble("It's a drink\n"),
      (err) => err.message.includes("I wouldn't actually recommend that"),
      'Dullsville must reject missing HALT with preregistered phrase'
    );
    assert.throws(
      () => bostin.compile("It's a drink\n"),
      (err) => err.message.includes("I wouldn't actually recommend that"),
      "Bostin' must reject missing HALT with preregistered phrase"
    );

    // Zero-count repeat in Bostin' must match REPEAT 0 + HALT in sim.js.
    const zeroDirect = sim.runProgram(params, 99, [{ op: 'REPEAT', count: 0, body: 'STEP' }, 'HALT']);
    const zeroBostin = bostin.runBostin(
      "I'm going to finish that one 0 { It's a drink }\nanyway it's horrible thank you\n",
      params,
      99
    );
    assert.strictEqual(
      Buffer.compare(Buffer.from(JSON.stringify(zeroDirect)), Buffer.from(JSON.stringify(zeroBostin))),
      0,
      'Zero-count repeat mismatch'
    );

    return `${exampleNames.length} examples verified byte-identical across sim.js, Dullsville, and Bostin'; missing-HALT and zero-repeat verified`;
  })
);

// ---------------------------------------------------------------------------
// Test 2: No new behaviour (static scan + runtime check + bad-build control)
// ---------------------------------------------------------------------------
results.push(
  runTest('Test 2: No new behaviour + bad-build control', () => {
    // 2a. Verify immutable Phase 3/data files are unmodified.
    for (const [relPath, expectedHash] of Object.entries(EXPECTED_IMMUTABLE_SHA256)) {
      const actualHash = sha256File(path.join(REPO_ROOT, relPath));
      assert.strictEqual(actualHash, expectedHash, `Immutable file modified: ${relPath}`);
    }

    // 2b. Static scan of dullsville.js and bostin.js.
    const dSource = fs.readFileSync(path.join(ROOT, 'dullsville.js'), 'utf8');
    const bSource = fs.readFileSync(path.join(ROOT, 'bostin.js'), 'utf8');
    const staticIssues = [
      ...staticScanToolchainSource(dSource, 'dullsville.js'),
      ...staticScanToolchainSource(bSource, 'bostin.js')
    ];
    assert.deepStrictEqual(staticIssues, [], `Static scan failed: ${staticIssues.join('; ')}`);

    // 2c. Runtime validation across all examples.
    for (const ex of ['single_tasting', 'flight_of_seven', 'two_rounds']) {
      const dProg = dullsville.assemble(fs.readFileSync(path.join(EXAMPLES_DIR, `${ex}.dullsville`), 'utf8'));
      const bProg = dullsville.assemble(
        bostin.compile(fs.readFileSync(path.join(EXAMPLES_DIR, `${ex}.bostin`), 'utf8'))
      );
      validateEmittedProgram(dProg);
      validateEmittedProgram(bProg);
    }

    // 2d. Deliberately bad build control: inject a 4th operation ("BOOST") into dullsville.js.
    const badSource = dSource.replace(
      "program.push('STEP');",
      "program.push('STEP'); program.push({ op: 'BOOST', delta: 0.25 });"
    );
    assert.notStrictEqual(badSource, dSource, 'Bad-build injection failed to mutate source');

    // Static scan MUST catch the bad build.
    const badStaticIssues = staticScanToolchainSource(badSource, 'dullsville.bad.js');
    assert.ok(
      badStaticIssues.length > 0,
      'Bad-build control failed: static scan did not catch 4th operation BOOST'
    );

    // Execute the bad build in an isolated sandboxed module context and confirm BOTH
    // validateEmittedProgram AND unmodified sim.runProgram reject its output.
    const badModule = { exports: {} };
    const badSandbox = {
      require: (id) => (id === '../architecture/sim.js' ? sim : require(id)),
      module: badModule,
      exports: badModule.exports,
      __dirname: ROOT,
      __filename: path.join(ROOT, 'dullsville.bad.js'),
      process
    };
    vm.runInNewContext(badSource, badSandbox, { filename: 'dullsville.bad.js' });
    const badProgram = badModule.exports.assemble("It's a drink\nanyway it's horrible thank you\n");

    assert.throws(
      () => validateEmittedProgram(badProgram),
      /Disallowed opcode/,
      'Bad-build control failed: runtime validator did not catch 4th operation BOOST'
    );
    const params = sim.loadParams(PARAMS_PATH);
    assert.throws(
      () => sim.runProgram(params, 1, badProgram),
      /Unknown instruction/,
      'Bad-build control failed: sim.js did not reject 4th operation BOOST'
    );

    return '6 immutable hashes verified; static + runtime scans clean; bad-build control (4th op BOOST) caught by static scan, runtime validator, and sim.js';
  })
);

// ---------------------------------------------------------------------------
// Test 3: Honest names
// ---------------------------------------------------------------------------
results.push(
  runTest('Test 3: Honest names', () => {
    const filesToScan = [
      'dullsville.js',
      'bostin.js',
      'display.html',
      'README.md',
      'examples/single_tasting.bostin',
      'examples/single_tasting.dullsville',
      'examples/single_tasting.expected.json',
      'examples/flight_of_seven.bostin',
      'examples/flight_of_seven.dullsville',
      'examples/flight_of_seven.expected.json',
      'examples/two_rounds.bostin',
      'examples/two_rounds.dullsville',
      'examples/two_rounds.expected.json'
    ];
    if (fs.existsSync(path.join(ROOT, 'REPORT.md'))) {
      filesToScan.push('REPORT.md');
    }

    const allViolations = [];
    for (const rel of filesToScan) {
      const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      allViolations.push(...scanTextForDishonestNames(content, rel));
    }
    assert.deepStrictEqual(allViolations, [], `Honest-names violations:\n${allViolations.join('\n')}`);

    // Positive controls: ensure the scanner rejects every banned term.
    const bannedSamples = [
      'The output converges over time.',
      'He is warming up to it.',
      'Actually quite lovely.',
      'Fixed point attractor reached.',
      'Upward drift detected.'
    ];
    for (const sample of bannedSamples) {
      const hits = scanTextForDishonestNames(sample, 'synthetic_control');
      assert.ok(hits.length > 0, `Scanner failed to reject synthetic sample: ${sample}`);
    }

    // Verify README.md line 1 states plainly that the engine does not converge.
    const readmeFirstLine = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').split(/\r?\n/)[0];
    assert.ok(
      /does not converge/i.test(readmeFirstLine),
      `README.md line 1 must state that the engine does not converge; got: "${readmeFirstLine}"`
    );

    return `${filesToScan.length} deliverable files scanned clean; 5 positive controls rejected; README line 1 disclaimer verified`;
  })
);

// ---------------------------------------------------------------------------
// Test 4: Provenance
// ---------------------------------------------------------------------------
results.push(
  runTest('Test 4: Provenance', () => {
    const verbatimLines = fs.readFileSync(VERBATIM_PATH, 'utf8').split(/\r?\n/);

    // Check all 7 toolchain names in dullsville.NAMES.
    const nameEntries = Object.values(dullsville.NAMES);
    for (const entry of nameEntries) {
      const lineText = verbatimLines[entry.line - 1];
      assert.ok(typeof lineText === 'string', `Line ${entry.line} missing in verbatim_highlights.md`);
      assert.ok(
        lineText.includes(entry.captionMatch),
        `Line ${entry.line} does not contain "${entry.captionMatch}" (for "${entry.phrase}"): ${lineText}`
      );
    }

    // Check all 7 display rubric labels in dullsville.RUBRIC.
    for (const entry of dullsville.RUBRIC) {
      const lineText = verbatimLines[entry.line - 1];
      assert.ok(typeof lineText === 'string', `Line ${entry.line} missing in verbatim_highlights.md`);
      assert.ok(
        lineText.includes(entry.label),
        `Line ${entry.line} does not contain rubric label "${entry.label}": ${lineText}`
      );
    }

    // Confirm display.html carries the exact same phrases and rubric labels.
    const displayHtml = fs.readFileSync(DISPLAY_PATH, 'utf8');
    for (const key of ['sessionStart', 'step', 'repeat', 'halt', 'missingHaltError']) {
      assert.ok(
        displayHtml.includes(dullsville.NAMES[key].phrase),
        `display.html missing phrase for ${key}`
      );
    }
    for (const entry of dullsville.RUBRIC) {
      assert.ok(
        displayHtml.includes(entry.label),
        `display.html missing rubric label "${entry.label}"`
      );
    }

    return `${nameEntries.length} toolchain names + ${dullsville.RUBRIC.length} rubric labels verified against data/verbatim_highlights.md`;
  })
);

// ---------------------------------------------------------------------------
// Test 5: Display
// ---------------------------------------------------------------------------
results.push(
  runTest('Test 5: Display (rounding, clamping, raw value alongside, equivalence)', () => {
    const html = fs.readFileSync(DISPLAY_PATH, 'utf8');

    // Confirm zero external dependencies (no external http/https script/link/import).
    assert.ok(
      !/<(script|link)[^>]+(src|href)\s*=\s*["']https?:\/\//i.test(html),
      'display.html must have zero external script/link dependencies'
    );

    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(scriptMatch, 'display.html missing inline <script>');

    const win = {};
    vm.runInNewContext(scriptMatch[1], { window: win, Math, Number, String, Object, Array, JSON, Error });
    const api = win.PHASE4_DISPLAY;
    assert.ok(api, 'display.html did not expose window.PHASE4_DISPLAY');

    // Boundary and interior checks for round half toward +Infinity (Math.floor(x + 0.5)) clamped to [-3, +3].
    const cases = [
      [-100.0, -3, 'disgusting'],
      [-3.6, -3, 'disgusting'],
      [-3.5, -3, 'disgusting'],
      [-2.500001, -3, 'disgusting'],
      [-2.5, -2, 'horrid'],
      [-2.499999, -2, 'horrid'],
      [-1.500001, -2, 'horrid'],
      [-1.5, -1, 'ever so slightly meh'],
      [-0.500001, -1, 'ever so slightly meh'],
      [-0.5, 0, "it's all right"],
      [-0.0, 0, "it's all right"],
      [0.0, 0, "it's all right"],
      [0.499999, 0, "it's all right"],
      [0.5, 1, 'not bad'],
      [1.499999, 1, 'not bad'],
      [1.5, 2, 'excellent'],
      [2.499999, 2, 'excellent'],
      [2.5, 3, 'superb'],
      [3.6, 3, 'superb'],
      [100.0, 3, 'superb']
    ];

    for (const [raw, expectedScore, expectedLabel] of cases) {
      const rounded = api.roundAndClamp(raw);
      assert.strictEqual(Object.is(rounded, -0), false, `Negative zero produced for ${raw}`);
      assert.strictEqual(rounded, expectedScore, `roundAndClamp(${raw}) = ${rounded}, expected ${expectedScore}`);

      const formatted = api.formatReading(raw);
      assert.strictEqual(formatted.raw, raw, `Raw value not preserved for ${raw}`);
      assert.strictEqual(formatted.rawText, String(raw), `Raw text mismatch for ${raw}`);
      assert.strictEqual(formatted.rounded, expectedScore, `Formatted score mismatch for ${raw}`);
      assert.strictEqual(formatted.label, expectedLabel, `Formatted label mismatch for ${raw}`);
      assert.ok(
        formatted.displayText.includes(String(raw)) && formatted.displayText.includes(expectedLabel),
        `displayText must include both raw value and label: ${formatted.displayText}`
      );
    }

    // Confirm display.html's embedded simulator matches architecture/sim.js byte-for-byte.
    const params = sim.loadParams(PARAMS_PATH);
    for (const ex of ['single_tasting', 'flight_of_seven', 'two_rounds']) {
      const expectedSpec = JSON.parse(fs.readFileSync(path.join(EXAMPLES_DIR, `${ex}.expected.json`), 'utf8'));
      const bSrc = fs.readFileSync(path.join(EXAMPLES_DIR, `${ex}.bostin`), 'utf8');
      const dSrc = api.compileBostin(bSrc);
      const prog = api.assembleDullsville(dSrc);
      const res = api.runProgram(api.PARAMS, expectedSpec.seed, prog);
      const direct = sim.runProgram(params, expectedSpec.seed, expectedSpec.reference_program);

      assert.strictEqual(
        Buffer.compare(Buffer.from(JSON.stringify(res)), Buffer.from(JSON.stringify(direct))),
        0,
        `display.html output diverged from architecture/sim.js on ${ex}`
      );

      // Confirm formatting readings never mutates res.outputs.
      const before = JSON.stringify(res.outputs);
      res.outputs.forEach((v) => api.formatReading(v));
      assert.strictEqual(JSON.stringify(res.outputs), before, 'Display formatting mutated outputs');
    }

    return `${cases.length} boundary/interior cases passed; raw values preserved alongside labels; embedded simulator byte-identical to sim.js`;
  })
);

const failed = results.filter((r) => !r.passed);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} tests passed.`);
if (failed.length > 0) {
  process.exit(1);
}
