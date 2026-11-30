The "JM Convergence Engine" does not converge (Phase 2 found no order effect, no fixed point, and no alcohol effect; the name is historical).

# Phase 4 Software Suite

Zero-dependency JavaScript toolchain implementing `PREREGISTRATION-PHASE4.md` on top of the unmodified Phase 3 simulator (`architecture/sim.js`) and constants (`architecture/params.json`).

The suite adds **no instructions, no state, and no behaviour**. Every Bostin' program compiles to Dullsville assembly, and every Dullsville program assembles strictly to the three Phase 3 operations: `STEP`, `REPEAT`, and `HALT`.

## Names and Provenance

Every identifier and label is drawn from `data/verbatim_highlights.md`, cited by 1-indexed line number:

| Thing | Name | Source |
|---|---|---|
| The machine | **JM Convergence Engine** (historical name; Phase 2 found it does not converge) | `CONCEPT.md` |
| Session start (implicit, draws the mood once) | **I don't want to prejudice this item** | `data/verbatim_highlights.md` line 193 (caption: "the Prejudice") |
| `STEP` | **It's a drink** | `data/verbatim_highlights.md` line 84 |
| `REPEAT n` | **I'm going to finish that one** | `data/verbatim_highlights.md` line 165 |
| `HALT` | **anyway it's horrible thank you** | `data/verbatim_highlights.md` line 107 |
| Error: program ends without `HALT` | **I wouldn't actually recommend that** | `data/verbatim_highlights.md` line 252 |
| Assembler | **Dullsville** | `data/verbatim_highlights.md` line 38 ("dullsville") |
| Higher-level language | **Bostin'** | `data/verbatim_highlights.md` line 26 (caption: "Boston") |

### Display Rubric (Presentation Only)

Readings remain unbounded IEEE 754 floats from `architecture/sim.js`. In `display.html`, each raw reading is shown alongside its rounded integer (round half toward +∞ via `Math.floor(x + 0.5)`, clamped to `[-3, +3]`) and rubric label. Rounding never feeds back into the machine.

| Rounded | Label | Source |
|---:|---|---|
| −3 | disgusting | `data/verbatim_highlights.md` line 57 |
| −2 | horrid | `data/verbatim_highlights.md` line 44 |
| −1 | ever so slightly meh | `data/verbatim_highlights.md` line 27 |
| 0 | it's all right | `data/verbatim_highlights.md` line 7 |
| +1 | not bad | `data/verbatim_highlights.md` line 29 |
| +2 | excellent | `data/verbatim_highlights.md` line 48 |
| +3 | superb | `data/verbatim_highlights.md` line 35 |

## How to Run

Requires Node.js (tested on Node v18.20.4) with zero external packages.

### Run the full preregistered test suite (tests 1–5)

```bash
node test.js
```

### Assemble and run a Dullsville program

```bash
# Print assembled sim.js instruction array
node dullsville.js examples/flight_of_seven.dullsville

# Assemble and execute via unmodified architecture/sim.js
node dullsville.js examples/flight_of_seven.dullsville --run --seed 104729
```

### Compile, assemble, and run a Bostin' program

```bash
# Compile Bostin' to Dullsville source
node bostin.js examples/two_rounds.bostin

# Compile and assemble to sim.js instruction array
node bostin.js examples/two_rounds.bostin --assemble

# Compile, assemble, and execute via unmodified architecture/sim.js
node bostin.js examples/two_rounds.bostin --run --seed 424242
```

### Open the display page

Open `display.html` directly in any browser (single self-contained file, zero dependencies).

### Post-delivery note (2026-11-30)

As delivered, the scripts expected `architecture/`, `data/` and the Phase 2/4 documents inside `software/`. In this repo they live one level up, so `require` and file paths in `dullsville.js`, `bostin.js` and `test.js` were changed to point at the repo root. No behaviour changed: same six immutable hashes, same outputs, and `node test.js` passes 5/5 from a fresh clone.
