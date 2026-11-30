'use strict';

const fs = require('fs');
const path = require('path');
const sim = require('../architecture/sim.js');
const dullsville = require('./dullsville.js');

const { NAMES } = dullsville;

/**
 * Tokenize Bostin' source into a flat stream of tokens.
 * Grammar:
 *   program      := sessionStart? statement*
 *   statement    := step | repeat_block | halt
 *   repeat_block := "I'm going to finish that one" <uint> "{" statement* "}"
 */
function tokenize(source) {
  if (typeof source !== 'string') {
    throw new Error("Bostin' source must be a string.");
  }

  const tokens = [];
  const lines = source.split(/\r?\n/);
  const startPhrase = NAMES.sessionStart.phrase;
  const stepPhrase = NAMES.step.phrase;
  const repeatPhrase = NAMES.repeat.phrase;
  const haltPhrase = NAMES.halt.phrase;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    let rest = lines[i].trim();

    if (rest === '' || rest.startsWith('#') || rest.startsWith('//')) {
      continue;
    }

    while (rest.length > 0) {
      rest = rest.trimStart();
      if (rest.length === 0 || rest.startsWith('#') || rest.startsWith('//')) {
        break;
      }

      if (rest[0] === '{') {
        tokens.push({ type: 'LBRACE', line: lineNum });
        rest = rest.slice(1);
        continue;
      }

      if (rest[0] === '}') {
        tokens.push({ type: 'RBRACE', line: lineNum });
        rest = rest.slice(1);
        continue;
      }

      if (rest[0] === ';') {
        rest = rest.slice(1);
        continue;
      }

      if (rest.startsWith(startPhrase)) {
        tokens.push({ type: 'START', line: lineNum });
        rest = rest.slice(startPhrase.length);
        continue;
      }

      if (rest.startsWith(stepPhrase)) {
        tokens.push({ type: 'STEP', line: lineNum });
        rest = rest.slice(stepPhrase.length);
        continue;
      }

      if (rest.startsWith(haltPhrase)) {
        tokens.push({ type: 'HALT', line: lineNum });
        rest = rest.slice(haltPhrase.length);
        continue;
      }

      if (rest.startsWith(repeatPhrase)) {
        const after = rest.slice(repeatPhrase.length);
        const match = after.match(/^\s+(\d+)/);
        if (!match) {
          throw new Error(
            `Bostin' syntax error on line ${lineNum}: expected a non-negative integer count after "${repeatPhrase}".`
          );
        }
        const count = Number(match[1]);
        if (!Number.isSafeInteger(count) || count < 0) {
          throw new Error(
            `Bostin' syntax error on line ${lineNum}: invalid repeat count "${match[1]}".`
          );
        }
        tokens.push({ type: 'REPEAT', count, line: lineNum });
        rest = after.slice(match[0].length);
        continue;
      }

      throw new Error(`Bostin' syntax error on line ${lineNum}: unexpected token near "${rest}".`);
    }
  }

  return tokens;
}

/**
 * Parse tokenized Bostin' source into an AST.
 */
function parse(source) {
  const tokens = tokenize(source);
  let pos = 0;
  let hasStart = false;

  if (pos < tokens.length && tokens[pos].type === 'START') {
    hasStart = true;
    pos += 1;
  }

  function parseBlock(insideBraces) {
    const body = [];
    while (pos < tokens.length) {
      const tok = tokens[pos];

      if (tok.type === 'RBRACE') {
        if (!insideBraces) {
          throw new Error(`Bostin' syntax error on line ${tok.line}: unexpected "}".`);
        }
        pos += 1;
        return body;
      }

      if (tok.type === 'START') {
        throw new Error(
          `Bostin' syntax error on line ${tok.line}: "${NAMES.sessionStart.phrase}" may only appear once at the start of a program.`
        );
      }

      if (tok.type === 'STEP') {
        body.push({ kind: 'STEP', line: tok.line });
        pos += 1;
        continue;
      }

      if (tok.type === 'HALT') {
        body.push({ kind: 'HALT', line: tok.line });
        pos += 1;
        continue;
      }

      if (tok.type === 'REPEAT') {
        pos += 1;
        if (pos >= tokens.length || tokens[pos].type !== 'LBRACE') {
          throw new Error(
            `Bostin' syntax error on line ${tok.line}: expected "{" after "${NAMES.repeat.phrase} ${tok.count}".`
          );
        }
        pos += 1;
        const inner = parseBlock(true);
        body.push({ kind: 'REPEAT', count: tok.count, body: inner, line: tok.line });
        continue;
      }

      throw new Error(`Bostin' syntax error on line ${tok.line}: unexpected "${tok.type}".`);
    }

    if (insideBraces) {
      throw new Error("Bostin' syntax error: unclosed \"{\" block.");
    }
    return body;
  }

  const statements = parseBlock(false);
  return { hasStart, statements };
}

/**
 * Emit Dullsville lines from a list of AST statements.
 * Returns { lines, halted }.
 */
function emitStatements(statements) {
  const lines = [];
  let halted = false;

  for (const stmt of statements) {
    if (halted) {
      break;
    }

    if (stmt.kind === 'STEP') {
      lines.push(NAMES.step.phrase);
      continue;
    }

    if (stmt.kind === 'HALT') {
      lines.push(NAMES.halt.phrase);
      halted = true;
      break;
    }

    if (stmt.kind === 'REPEAT') {
      if (stmt.count === 0) {
        // Explicit zero-count repeat preserves structure without stepping.
        lines.push(`${NAMES.repeat.phrase} 0`);
        continue;
      }

      // Fast path: body consists purely of STEP statements -> single Dullsville REPEAT.
      const allSteps = stmt.body.length > 0 && stmt.body.every((node) => node.kind === 'STEP');
      if (allSteps) {
        lines.push(`${NAMES.repeat.phrase} ${stmt.count * stmt.body.length}`);
        continue;
      }

      // General case: expand nested blocks or halt-containing bodies cleanly.
      for (let i = 0; i < stmt.count; i++) {
        const sub = emitStatements(stmt.body);
        for (const l of sub.lines) {
          lines.push(l);
        }
        if (sub.halted) {
          halted = true;
          break;
        }
      }
      continue;
    }

    throw new Error(`Internal compiler error: unknown AST node "${stmt.kind}".`);
  }

  return { lines, halted };
}

/**
 * Compile Bostin' source to Dullsville assembly source.
 */
function compile(source) {
  const ast = parse(source);
  const outLines = [];

  if (ast.hasStart) {
    outLines.push(NAMES.sessionStart.phrase);
  }

  const emitted = emitStatements(ast.statements);
  for (const line of emitted.lines) {
    outLines.push(line);
  }

  if (!emitted.halted) {
    throw new Error(
      `${NAMES.missingHaltError.phrase}: program terminated without "${NAMES.halt.phrase}".`
    );
  }

  return outLines.join('\n') + '\n';
}

/**
 * Compile Bostin' source, assemble via Dullsville, and run via unmodified sim.js.
 */
function runBostin(source, params, seed) {
  const dullsvilleSource = compile(source);
  return dullsville.runDullsville(dullsvilleSource, params, seed);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  let inputFile = null;
  let shouldAssemble = false;
  let shouldRun = false;
  let seed = 20261129;
  let paramsPath = path.join(__dirname, '..', 'architecture', 'params.json');

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--assemble') {
      shouldAssemble = true;
    } else if (args[i] === '--run') {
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
      'Usage: node bostin.js <program.bostin> [--assemble | --run] [--seed <uint32>] [--params <path>]\n'
    );
    process.exit(1);
  }

  const source = fs.readFileSync(inputFile, 'utf8');
  if (shouldRun) {
    const params = sim.loadParams(paramsPath);
    const result = runBostin(source, params, seed);
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } else if (shouldAssemble) {
    const dullsvilleSource = compile(source);
    const program = dullsville.assemble(dullsvilleSource);
    process.stdout.write(JSON.stringify(program, null, 2) + '\n');
  } else {
    const dullsvilleSource = compile(source);
    process.stdout.write(dullsvilleSource);
  }
}

module.exports = {
  tokenize,
  parse,
  compile,
  runBostin
};
