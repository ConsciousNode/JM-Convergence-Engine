# Preregistration: Phase 3 (architecture)

*Committed 2026-11-29, after `PHASE2-CONCLUSION.md` and before any architecture work. It is not modified afterwards. If a rule turns out to be wrong, both versions are reported.*

*Authors: Kham, Kehai Interim. Guiding principle (Kham): protect the integrity of the data; don't defend the initial hypothesis.*

## The rule

The architecture is derived **only** from what Phase 2 measured:

1. **State.** Each run (a "session", standing in for one video) holds one assessment value. It is drawn once at the start, from the distribution of per-video starting levels Phase 2 fitted (M0/M2: pooled mean μ_a plus the spread between videos).
2. **Step.** Each consumption step returns the current assessment plus noise, with the noise sd measured in Phase 2. **The state does not drift.** The fitted slope is indistinguishable from 0, so no trend term is allowed in either direction.
3. **No fixed point, no attractor and no alcohol term.** T2 and T3 were not supported, so nothing in the design may approach a level, pull toward "actually quite lovely", or depend on drinks or alcohol consumed.
4. **Halting.** Phase 2 found no halting condition. So the machine has none built in from the data: a program halts only when it says so explicitly. A step count it chooses itself is allowed, because that is a program's choice and claims nothing about James May.
5. **Every parameter cites its source.** Each constant (μ_a, the between-session spread, the noise sd) is read by a script from `analysis/stage-b/results.jsonl` (or from a refit of the same data and code), with the file hash recorded. No constant is typed in by hand.

## Forbidden

- Any convergence, attractor, ratchet or "warming up" mechanic, however it is named or described.
- Any trend term, positive or negative ("souring" included).
- Picking or tuning parameters so that "actually quite lovely" turns up more often than the measured distribution gives.
- Naming the output or the opcodes so that they claim convergence. Names from James May quotes are welcome in Phase 4, as long as they don't misdescribe what the machine does.

## Tests the architecture must pass

1. **Data fidelity.** Simulate as many sessions as the data has, with the same numbers of steps. The simulated starting levels, the spread within a session and the slope must each fall inside the CIs Phase 2 measured.
2. **No hidden convergence.** Over 10,000 simulated sessions, the fitted slope's CI must include 0, and M3's k must not be significantly above 0. The same Phase 2 code is used on the simulated data.
3. **Positive control.** A deliberately broken build that adds a convergence term must fail test 2.
4. **Provenance.** Each constant in the spec traces back to a `results.jsonl` hash.

## What counts as done

A spec (state, the step operation, a random source, I/O, how a program halts), plus the simulator and tests 1–4 passing, plus a report that states the null result plainly. Whatever the machine turns out to be, even "a very honest random number generator with a mood", that is the result.
