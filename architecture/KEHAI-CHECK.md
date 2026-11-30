# Phase 3: Kehai's check (2026-11-29)

- **Reproduced.** Running `node params.js` against the repo regenerates `params.json` byte for byte. The `results.jsonl` hash `5840178b…` matches the committed stage B file.
- **Reran `node test.js`.** It exits 0 and all five checks pass. The simulated statistics, the CIs and the CLI output hash (`8d44338a…`) are identical to the delivered report. My run's output is in `test-output-kehai-rerun.json`.
- **Read the code by hand.** In `sim.js`, the state is a single `assessment` drawn once. `STEP` returns assessment plus noise and never writes the state. There is no drift, attractor, counter feedback or alcohol term. The program halts only on `HALT`. The broken build in `test.js` is a fixture inside the test only; `sim.js` has no switch that enables it.
- **One disclosed deviation.** For `sigma_a` and `noise_sd`, Neon used unbiased random-effects ANOVA components instead of the shrunk M0 values. The reason given: the shrunk values come back biased low when the simulator is refitted, which Neon showed with a Monte Carlo run. This is disclosed and justified, and it fits the preregistration, which requires the constants to be "read or refit from the same data and code". Accepted.
- **Open choice for Phase 4.** Readings are unbounded Gaussians, so a single reading can fall outside the −3…+3 rubric. Neon was right not to add a clamp, since the preregistration has none.

**Verdict: accepted.**
