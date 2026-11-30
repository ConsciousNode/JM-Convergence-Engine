'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Deterministic 32-bit PRNG (Mulberry32), identical to Stage B fit.js:createRng.
 */
function createRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic standard normal sample via Box-Muller, identical to Stage B fit.js:randNormal.
 */
function randNormal(rng) {
  let u1 = rng();
  let u2 = rng();
  while (u1 <= 1e-12) u1 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

/**
 * Load and validate architecture constants from params.json.
 * No constant is hard-coded here.
 */
function loadParams(paramsPath = path.join(__dirname, 'params.json')) {
  const raw = JSON.parse(fs.readFileSync(paramsPath, 'utf8'));
  const c = raw && raw.constants;
  if (
    !c ||
    !Number.isFinite(c.mu_a) ||
    !Number.isFinite(c.sigma_a) ||
    !Number.isFinite(c.noise_sd) ||
    c.sigma_a < 0 ||
    c.noise_sd < 0
  ) {
    throw new Error(`Invalid params.json at ${paramsPath}: missing finite constants {mu_a, sigma_a, noise_sd}.`);
  }
  return raw;
}

/**
 * Initialize a single session machine.
 * Draws the immutable per-session assessment level once from Normal(mu_a, sigma_a).
 */
function createMachine(params, seed) {
  const constants = params && params.constants ? params.constants : params;
  if (
    !constants ||
    !Number.isFinite(constants.mu_a) ||
    !Number.isFinite(constants.sigma_a) ||
    !Number.isFinite(constants.noise_sd)
  ) {
    throw new Error('createMachine requires valid {mu_a, sigma_a, noise_sd} constants.');
  }
  const normalizedSeed = seed >>> 0;
  const rng = createRng(normalizedSeed);
  const assessment = constants.mu_a + constants.sigma_a * randNormal(rng);

  return {
    seed: normalizedSeed,
    constants: Object.freeze({
      mu_a: constants.mu_a,
      sigma_a: constants.sigma_a,
      noise_sd: constants.noise_sd
    }),
    rng,
    assessment,
    halted: false,
    step_count: 0,
    outputs: []
  };
}

/**
 * Execute one STEP instruction: emit assessment + noise_sd * Z without modifying assessment.
 */
function step(machine) {
  if (machine.halted) {
    throw new Error('Cannot execute STEP after HALT.');
  }
  const reading = machine.assessment + machine.constants.noise_sd * randNormal(machine.rng);
  machine.outputs.push(reading);
  machine.step_count += 1;
  return reading;
}

/**
 * Execute an explicit HALT instruction.
 */
function halt(machine) {
  machine.halted = true;
}

/**
 * Execute a program on a freshly initialized session.
 * Supported instructions:
 *   - "STEP" or { op: "STEP" }
 *   - { op: "REPEAT", count: <non-negative integer>, op_inner?: "STEP" }
 *   - "HALT" or { op: "HALT" }
 * A program must halt explicitly via HALT.
 */
function runProgram(params, seed, program) {
  if (!Array.isArray(program) || program.length === 0) {
    throw new Error('Program must be a non-empty array of instructions ending in HALT.');
  }
  const machine = createMachine(params, seed);

  for (let pc = 0; pc < program.length; pc++) {
    const instr = program[pc];
    const op = typeof instr === 'string' ? instr : instr && instr.op;

    if (op === 'STEP') {
      step(machine);
    } else if (op === 'REPEAT') {
      const count = instr.count;
      if (!Number.isInteger(count) || count < 0) {
        throw new Error(`Invalid REPEAT count at pc=${pc}: ${count}`);
      }
      const inner = instr.body || 'STEP';
      if (inner !== 'STEP') {
        throw new Error(`Unsupported REPEAT body "${inner}" at pc=${pc}; only "STEP" is supported.`);
      }
      for (let i = 0; i < count; i++) {
        step(machine);
      }
    } else if (op === 'HALT') {
      halt(machine);
      break;
    } else {
      throw new Error(`Unknown instruction at pc=${pc}: ${JSON.stringify(instr)}`);
    }
  }

  if (!machine.halted) {
    throw new Error('Program terminated without an explicit HALT instruction.');
  }

  return {
    seed: machine.seed,
    assessment: machine.assessment,
    step_count: machine.step_count,
    halted: machine.halted,
    outputs: machine.outputs.slice()
  };
}

/**
 * Convenience helper: run a program of `steps` STEP instructions followed by explicit HALT.
 */
function runSession(params, seed, steps) {
  if (!Number.isInteger(steps) || steps < 0) {
    throw new Error(`steps must be a non-negative integer, got ${steps}`);
  }
  const program = [{ op: 'REPEAT', count: steps, body: 'STEP' }, 'HALT'];
  return runProgram(params, seed, program);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  let seed = 20261129;
  let steps = 7;
  let paramsPath = path.join(__dirname, 'params.json');

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--seed' && args[i + 1] !== undefined) seed = Number(args[++i]);
    else if (args[i] === '--steps' && args[i + 1] !== undefined) steps = Number(args[++i]);
    else if (args[i] === '--params' && args[i + 1] !== undefined) paramsPath = args[++i];
  }

  const params = loadParams(paramsPath);
  const result = runSession(params, seed, steps);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

module.exports = {
  createRng,
  randNormal,
  loadParams,
  createMachine,
  step,
  halt,
  runProgram,
  runSession
};
