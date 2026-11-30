# Phase 3: derive the architecture

*Sent as written. Attach: `PREREGISTRATION-PHASE3.md`, `PHASE2-CONCLUSION.md`, `analysis/stage-b/results.jsonl`, the stage B code (`join.js`, `alcohol.js`, `fit.js`, `controls.js`), `data/reactions.json`, and `analysis/scoring/` (scores-A/B, key-A/B).*

---

Design and build a small computing architecture **exactly as `PREREGISTRATION-PHASE3.md` specifies.** Its rules are binding. Phase 2 found no convergence, no trend and no alcohol effect (see `PHASE2-CONCLUSION.md`). The architecture must carry that finding and add nothing to it.

## Deliverables (zero-dependency JavaScript runnable with Node, plus one Markdown spec)

1. `params.js`: reads every constant the architecture uses from `results.jsonl`, or refits it with the attached stage B code, and writes `params.json` with the sha256 of each source file. The constants are the per-session starting level (mean and between-session spread) and the noise sd. Nothing is typed in by hand.
2. `SPEC.md`: the architecture. It covers:
   - the state (one assessment value per session, drawn once);
   - the step operation (state plus noise, with no drift);
   - the random source (seeded and deterministic);
   - I/O;
   - how a program halts (only explicitly: there is no halting condition derived from the data).

   Keep it minimal. Leave naming in the style of James May quotes for Phase 4; names must not suggest convergence.
3. `sim.js`: a reference simulator of the architecture.
4. `test.js`: the preregistration's four tests:
   - data fidelity against the Phase 2 CIs;
   - no hidden convergence over 10,000 sessions, checked with the same stage B fitting code;
   - a broken build with a convergence term added, which must fail test 2;
   - provenance of every constant.
5. `REPORT.md`: what was built, the test output, and the null result stated plainly. Label each statement **Measured:** or **Hypothesis:**.

## Rules

- Never change the attached data, scores, keys, results or stage B code.
- If a requirement can't be met, or two requirements conflict, say so in `REPORT.md` and leave the check failing. Never weaken a test to make it pass.
- Don't add mechanics, parameters or claims the data doesn't support. That includes making the machine "more interesting".
- Determinism: two runs with the same seed must give byte-identical outputs.
