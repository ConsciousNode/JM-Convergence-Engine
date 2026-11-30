# Preregistration: Phase 4 (the software suite)

*Committed 2026-11-29 before any Phase 4 work, and not modified afterwards. Names were chosen by Kehai Interim (Kham: "dealer's choice").*

## Rules carried forward

- The machine is exactly the one in `architecture/SPEC.md`. Phase 4 adds **no instructions, no state and no behaviour**. The assembler, the language and the programs all compile down to `STEP`, `REPEAT` and `HALT`.
- Names can be as silly as we like, but no name, message or label may say or suggest that the machine converges, drifts, warms up or responds to alcohol.
- Every name is a phrase from `data/verbatim_highlights.md`, cited by line number. Where an auto-caption error is corrected, the correction is noted next to the name.

## Names

| Thing | Name | Source |
|---|---|---|
| The machine | **JM Convergence Engine.** The name is historical: Phase 2 found it does not converge, and the README says so in its first line | `CONCEPT.md` |
| Session start (implicit, draws the mood once) | **I don't want to prejudice this item** | line 193 (caption: "the Prejudice") |
| `STEP` | **It's a drink** | line 84 |
| `REPEAT n` | **I'm going to finish that one** | line 165 |
| `HALT` | **anyway it's horrible thank you** | line 107 |
| Error: program ends without `HALT` | **I wouldn't actually recommend that** | line 252 |
| Assembler | **Dullsville** | line 38 ("dullsville") |
| Higher-level language | **Bostin'** | line 26 (caption: "Boston") |

## Display (presentation only)

The machine's readings stay unbounded floats, exactly as `sim.js` gives them. A display layer *may* show each reading rounded and clamped onto the Phase 2 rubric, always next to the raw value:

| Rounded | Label | Source |
|---|---|---|
| −3 | disgusting | line 57 |
| −2 | horrid | line 44 |
| −1 | ever so slightly meh | line 27 |
| 0 | it's all right | line 7 |
| +1 | not bad | line 29 |
| +2 | excellent | line 48 |
| +3 | superb | line 35 |

The rounding never feeds back into the machine and is never stored as state.

## Tests (part of the deliverable)

1. **Equivalence.** Every example program, assembled by Dullsville or compiled from Bostin', produces outputs byte-identical to the same `STEP`/`REPEAT`/`HALT` program run directly in `architecture/sim.js`, with the same seed.
2. **No new behaviour.** A static scan plus a test confirm the toolchain only ever emits the three Phase 3 operations. A deliberately bad build of the toolchain that emits a fourth operation must be caught.
3. **Honest names.** A scan rejects any user-facing string containing "converge", "warm", "lovely", "attractor" or "drift". The only exceptions are the machine's historical name, quoted with its disclaimer, and this file.
4. **Provenance.** Each name in the toolchain matches its cited line in `verbatim_highlights.md`, apart from the corrections listed above.
5. **Display.** Rounding and clamping are correct at every boundary (e.g. −3.6 → −3, 0.5 → +1 by a stated rule), and the raw value is always shown alongside.

## Done

The suite is done when all of these exist:
- the Dullsville assembler;
- the Bostin' compiler, with a tiny grammar: sequences, `I'm going to finish that one n { … }` and the halt phrase;
- three example programs;
- an optional display page, single-file HTML with zero dependencies;
- tests 1–5 passing;
- a README whose first line states the null result.
