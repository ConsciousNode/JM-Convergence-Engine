'use strict';

const fs = require('fs');
const path = require('path');
const sim = require('../architecture/sim.js');

/**
 * Quote-derived names and provenance metadata from PREREGISTRATION-PHASE4.md.
 * Every phrase is cited to its 1-indexed line in data/verbatim_highlights.md.
 */
const NAMES = Object.freeze({
  sessionStart: Object.freeze({
    phrase: "I don't want to prejudice this item",
    line: 193,
    captionMatch: "I don't want the Prejudice this item",
    correction: 'caption: "the Prejudice"'
  }),
  step: Object.freeze({
    phrase: "It's a drink",
    line: 84,
    captionMatch: "It's a drink",
    correction: null
  }),
  repeat: Object.freeze({
    phrase: "I'm going to finish that one",
    line: 165,
    captionMatch: "I'm going to finish that one",
    correction: null
  }),
  halt: Object.freeze({
    phrase: "anyway it's horrible thank you",
    line: 107,
    captionMatch: "anyway it's horrible thank you",
    correction: null
  }),
  missingHaltError: Object.freeze({
    phrase: "I wouldn't actually recommend that",
    line: 252,
    captionMatch: "I wouldn't actually recommend that",
    correction: null
  }),
  assembler: Object.freeze({
    phrase: 'Dullsville',
    line: 38,
    captionMatch: 'dullsville',
    correction: '"dullsville"'
  }),
  language: Object.freeze({
    phrase: "Bostin'",
    line: 26,
    captionMatch: 'Boston',
    correction: 'caption: "Boston"'
  })
});

/**
 * Presentation-only rubric labels from PREREGISTRATION-PHASE4.md.
 * Never fed back into machine state.
 */
const RUBRIC = Object.freeze([
  Object.freeze({ score: -3, label: 'disgusting', line: 57 }),
  Object.freeze({ score: -2, label: 'horrid', line: 44 }),
  Object.freeze({ score: -1, label: 'ever so slightly meh', line: 27 }),
  Object.freeze({ score: 0, label: "it's all right", line: 7 }),
  Object.freeze({ score: 1, label: 'not bad', line: 29 }),
  Object.freeze({ score: 2, label: 'excellent', line: 48 }),
  Object.freeze({ score: 3, label: 'superb', line: 35 })
]);

const ALLOWED_OPS = Object.freeze(['STEP', 'REPEAT', 'HALT']);

/**
 * Assemble Dullsville source text into a sim.js program array.
 * Emits only the three Phase 3 operations: STEP, REPEAT, HALT.
 */
function assemble(source) {
  if (typeof source !== 'string') {
    throw new Error('Dullsville source must be a string.');
  }

  const lines = source.split(/\r?\n/);
  const program = [];
  let sawStart = false;
  let sawHalt = false;

  const repeatPrefix = NAMES.repeat.phrase;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const trimmed = lines[i].trim();

    if (trimmed === '' || trimmed.startsWith('#') || trimmed.startsWith('//')) {
      continue;
    }

    if (trimmed === NAMES.sessionStart.phrase) {
      if (sawStart || program.length > 0) {
        throw new Error(
          `Dullsville syntax error on line ${lineNum}: "${NAMES.sessionStart.phrase}" may only appear once at the start of a program.`
        );
      }
      sawStart = true;
      continue;
    }

    if (trimmed === NAMES.step.phrase) {
      program.push('STEP');
      continue;
    }

    if (trimmed === NAMES.halt.phrase) {
      program.push('HALT');
      sawHalt = true;
      continue;
    }

    if (trimmed.startsWith(repeatPrefix)) {
      const rest = trimmed.slice(repeatPrefix.length);
      if (rest.length === 0 || !/^\s+\d+$/.test(rest)) {
        throw new Error(
          `Dullsville syntax error on line ${lineNum}: expected a non-negative integer count after "${repeatPrefix}".`
        );
      }
      const count = Number(rest.trim());
      if (!Number.isSafeInteger(count) || count < 0) {
        throw new Error(
          `Dullsville syntax error on line ${lineNum}: invalid repeat count "${rest.trim()}".`
        );
      }
      program.push({ op: 'REPEAT', count, body: 'STEP' });
      continue;
    }

    throw new Error(`Dullsville syntax error on line ${lineNum}: unrecognized statement "${trimmed}".`);
  }

  if (!sawHalt || program.length === 0) {
    throw new Error(
      `${NAMES.missingHaltError.phrase}: program terminated without "${NAMES.halt.phrase}".`
    );
  }

  return program;
}

/**
 * Assemble Dullsville source and execute it via unmodified architecture/sim.js.
 */
function runDullsville(source, params, seed) {
  const program = assemble(source);
  return sim.runProgram(params, seed, program);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  let inputFile = null;
  let shouldRun = false;
  let seed = 20261129;
  let paramsPath = path.join(__dirname, '..', 'architecture', 'params.json');

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--run') {
      shouldRun = true;
    } else if (args[i] === '--seed' && args[i + 1] !== undefined) {
      seed = Number(args[++i]);
    } else if (args[i] === '--params' && args[i + 1] !== undefined) {
      paramsPath = args[++i];
    } else if (!inputFile && !args[i].startsWith('--')) {
      inputFile = args[i];
    } else {
      process.stderr.write(`Unknown argument: ${args[i]}\n`);
      process.exit(1);
    }
  }

  if (!inputFile) {
    process.stderr.write(
      'Usage: node dullsville.js <program.dullsville> [--run] [--seed <uint32>] [--params <path>]\n'
    );
    process.exit(1);
  }

  const source = fs.readFileSync(inputFile, 'utf8');
  if (shouldRun) {
    const params = sim.loadParams(paramsPath);
    const result = runDullsville(source, params, seed);
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } else {
    const program = assemble(source);
    process.stdout.write(JSON.stringify(program, null, 2) + '\n');
  }
}

module.exports = {
  NAMES,
  RUBRIC,
  ALLOWED_OPS,
  assemble,
  runDullsville
};
