# Phase 4 Report

*Prepared 2026-11-29 for the "JM Convergence Engine" (historical name; Phase 2 found it does not converge) Phase 4 software suite.*

Every statement below is labeled **Measured:** (directly observed by running code or hashing files in this environment) or **Hypothesis:** (a claim or expectation not directly measured here).

## 1. What Was Built

- **Measured:** `dullsville.js` implements the Dullsville assembler in zero-dependency Node.js JavaScript. It parses the preregistered quote-named mnemonics (`I don't want to prejudice this item`, `It's a drink`, `I'm going to finish that one <n>`, and `anyway it's horrible thank you`), emits only the three Phase 3 operations (`STEP`, `REPEAT`, `HALT`), throws `"I wouldn't actually recommend that"` if a program ends without `HALT`, and executes programs exclusively through the unmodified `architecture/sim.js`.
- **Measured:** `bostin.js` implements the Bostin' compiler in zero-dependency Node.js JavaScript. It parses sequences of statements, `I'm going to finish that one n { … }` blocks (including nested blocks and zero-count blocks), and the halt phrase, compiling to Dullsville assembly source and rejecting programs without a reachable halt phrase using `"I wouldn't actually recommend that"`.
- **Measured:** `examples/` contains three example programs, each in Bostin' (`.bostin`) and Dullsville (`.dullsville`), paired with fixed-seed expected outputs (`.expected.json`) generated from unmodified `architecture/sim.js`:
  - `single_tasting` (seed `20261129`, 1 step, `assessment = 1.33553611631579`, `outputs = [0.3125246069202725]`)
  - `flight_of_seven` (seed `104729`, 7 steps, `assessment = 1.296519857703544`)
  - `two_rounds` (seed `424242`, 8 steps via sequential steps and nested repeat blocks, `assessment = 0.608861745878837`)
- **Measured:** `display.html` is a single self-contained HTML file with zero external script or stylesheet dependencies. It runs Bostin' or Dullsville programs with the exact constants from `architecture/params.json` and Mulberry32/Box-Muller logic from `architecture/sim.js`, showing every raw unbounded float reading alongside its presentation-only rounded score (round half toward +∞ via `Math.floor(x + 0.5)`, clamped to `[-3, +3]`) and rubric label.
- **Measured:** `test.js` implements preregistered tests 1–5 from `PREREGISTRATION-PHASE4.md`, including byte-identical equivalence checks, static and runtime checks for no new behaviour, the deliberately bad-build control for Test 2 (injecting a fourth opcode `BOOST`), the honest-names scan with positive controls, line-number provenance checks against `data/verbatim_highlights.md`, and 20 boundary/interior display checks against the inline `<script>` inside `display.html`.
- **Measured:** `README.md` states on line 1 that the "JM Convergence Engine" does not converge (Phase 2 null result), provides the full names and display rubric tables with line citations to `data/verbatim_highlights.md`, and documents CLI and browser usage.

## 2. Immutability Verification

- **Measured:** None of the Phase 3 architecture files, data files, or preregistration documents were modified. SHA-256 hashes verified by `test.js`:
  - `architecture/sim.js`: `44f9755ad0606984035867153427ba903978e1355cbb8ca41f05eb7ed2be2d8b`
  - `architecture/params.json`: `27e5008df0b7e9ef34bb29f48ef92779f741afd25b4d358fd3258cf578723997`
  - `architecture/SPEC.md`: `4ed6dc8cc61c2b991d00b24a2d1a8d1f33715a2d6319cff12c69c12171e08738`
  - `data/verbatim_highlights.md`: `f66b7095c874dd8dcaea1fd191742ca492d827d406c7f81cbdd9482c745859a2`
  - `PREREGISTRATION-PHASE4.md`: `725852ff8d462486a2bb7775ed2992d011a79a80f633a874d629f2bc5107cf34`
  - `PHASE2-CONCLUSION.md`: `51cab4e879d29602b8db242f8ce2a63675d6f3c17a7b782ec5bf9e2ce290c088`

## 3. Test Execution and Results

- **Measured:** On Node.js `v18.20.4`, running `node test.js` produced the following output (exit code `0`):

```text
[PASS] Test 1: Equivalence & Determinism — 3 examples verified byte-identical across sim.js, Dullsville, and Bostin'; missing-HALT and zero-repeat verified
[PASS] Test 2: No new behaviour + bad-build control — 6 immutable hashes verified; static + runtime scans clean; bad-build control (4th op BOOST) caught by static scan, runtime validator, and sim.js
[PASS] Test 3: Honest names — 14 deliverable files scanned clean; 5 positive controls rejected; README line 1 disclaimer verified
[PASS] Test 4: Provenance — 7 toolchain names + 7 rubric labels verified against data/verbatim_highlights.md
[PASS] Test 5: Display (rounding, clamping, raw value alongside, equivalence) — 20 boundary/interior cases passed; raw values preserved alongside labels; embedded simulator byte-identical to sim.js

Summary: 5/5 tests passed.
```

- **Measured:** During initial test execution prior to finalizing `display.html`, Test 3 caught two lines in `display.html` where the historical name and its Phase 2 disclaimer were split across separate lines; consolidating the historical name and disclaimer onto a single heading line resolved the violation without weakening Test 3.
- **Measured:** Static HTML/JS validation (`check_web_app.py`) on `display.html` returned `OK: no issues found.`
- **Measured:** No preregistered requirements conflicted or could not be met.

## 4. Hypotheses and Scope Limits

- **Hypothesis:** Any future Bostin' program written within the preregistered grammar (sequences, `I'm going to finish that one n { … }`, and the halt phrase) will compile to Dullsville and execute through `architecture/sim.js` with zero added behaviour and deterministic byte-identical output for a fixed seed on any ECMAScript-compliant Node.js runtime.
- **Hypothesis:** Opening `display.html` in any modern desktop or mobile browser will render the same raw readings and rubric labels verified under Node's `vm` context in Test 5, because it uses standard IEEE 754 `Math.imul`, `Math.log`, `Math.cos`, `Math.sqrt`, and `Math.floor` with zero external dependencies.
