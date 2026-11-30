# Phase 4: the software suite

*Sent as written. Attach: `PREREGISTRATION-PHASE4.md`, `architecture/SPEC.md`, `architecture/sim.js`, `architecture/params.json`, `data/verbatim_highlights.md`, `PHASE2-CONCLUSION.md`.*

---

Build the software suite **exactly as `PREREGISTRATION-PHASE4.md` specifies.** Its rules are binding. Use zero-dependency JavaScript runnable with Node. The display page, if built, is one self-contained HTML file.

## Deliverables

1. `dullsville.js`: the assembler. It reads the quote-named mnemonics and emits a `sim.js` program array.
2. `bostin.js`: the compiler for Bostin'. The grammar is tiny: a sequence of statements, `I'm going to finish that one n { … }`, and the halt phrase. It compiles to Dullsville source.
3. `examples/`: three programs, each in Bostin' and in Dullsville, with expected outputs for fixed seeds.
4. `display.html` (optional): runs a program and shows each raw reading with its rounded rubric label.
5. `test.js`: the preregistration's tests 1–5, including the bad-build control for test 2.
6. `README.md`: its first line states plainly that the engine does not converge (Phase 2). Then the names table with line citations, then how to run it.
7. `REPORT.md`: what was built and the test output. Label each statement **Measured:** or **Hypothesis:**.

## Rules

- **Never change `sim.js`, `params.json`, `SPEC.md` or the data.** The suite runs programs through the unmodified `sim.js`.
- Don't add instructions, state, branching on outputs, or any behaviour the spec doesn't have.
- If a requirement can't be met, or two requirements conflict, say so in `REPORT.md` and leave the check failing. Never weaken a test to make it pass.
- Determinism: the same seed and program give byte-identical outputs.
