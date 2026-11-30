# Phase 3 Report (`REPORT.md`)

## 1. Null Result Stated Plainly

- **Measured:** Phase 2 (`PHASE2-CONCLUSION.md`, `results.jsonl`) found no order effect (`M2` slope `b = -0.0259`, 95% CI `[-0.1102, 0.0382]`, one-sided permutation `p = 0.8128`), no convergence toward a fixed point (`M3` `k = 0.0076`, 95% CI `[0, 0.0369]`; `M3 - M2` LOVO MAE difference `+0.00002`, 95% CI `[-0.0031, 0.0027]`), no alcohol effect (`M4 - M3` LOVO MAE difference `+0.0119`, 95% CI `[-0.0147, 0.0333]`), no warming on repeated items (47 pairs: 13 up, 21 down, 13 unchanged; mean change `-0.3085`, sign-test `p = 0.9393`), and no data-derived halting condition.
- **Measured:** Carrying only what Phase 2 measured into Phase 3 produces a minimal, non-converging stochastic machine: a single immutable per-session assessment level drawn once at initialization, plus independent zero-mean Gaussian noise at each `STEP`, halting only on an explicit `HALT` instruction.
- **Hypothesis:** In Phase 4, instruction and output names may be styled after James May quotes for presentation, provided none of those names imply convergence, drift, or alcohol-driven state change.

## 2. What Was Built

- **Measured:** `params.js` reads `results.jsonl` and refits the attached unmodified Stage B code (`join.js`, `alcohol.js`, `fit.js`, `controls.js`) on the attached Phase 2 data (`reactions.json`, `scores-A.json`, `scores-B.json`, `key-A.json`, `key-B.json`), verifies every SHA-256 hash against `results.jsonl`, and writes `params.json` with zero hand-typed constants.
- **Measured:** `params.json` records the three architecture constants and all 10 source file SHA-256 hashes:
  - `mu_a = 0.4300912644922736` (read directly from `results.jsonl` `models_real.data.models.M0.mu_a` and cross-checked to `< 1e-12` against `fit.js:fitM0`).
  - `sigma_a = 1.0281167933859745` (unbiased one-way random-effects ANOVA between-video SD `sqrt((MS_between - MS_within) / n0)` computed on the Stage B joined scored videos, avoiding double-shrinkage bias from `fitM0`'s `lambda = 1` ridge penalty).
  - `noise_sd = 1.4292487789107169` (unbiased one-way random-effects ANOVA within-video SD `sqrt(MS_within)` computed on the Stage B joined scored videos, avoiding `N` vs `N - V` downward bias; raw `M0` residual SD `sqrt(M0.sse / 217) = 1.3381082608211066` and `residual_sd_M3 = 1.3317990291010047` are also preserved in `phase2_reference`).
- **Measured:** `SPEC.md` specifies the architecture's state (one immutable `assessment` per session), `STEP` operation (`assessment + noise_sd * Z`, zero drift), deterministic random source (Mulberry32 + Box-Muller matching `fit.js`), minimal I/O and instruction set (`STEP`, `REPEAT`, `HALT`), explicit-only halting, and forbidden mechanics.
- **Measured:** `sim.js` implements the zero-dependency Node.js reference simulator, loading all constants from `params.json` at runtime and rejecting both programs without explicit `HALT` and `STEP` calls after `HALT`.
- **Measured:** `test.js` runs determinism/invariant checks plus all four preregistered Phase 3 tests using the unmodified Stage B code directly, exiting `0` only if every check passes.
- **Measured:** None of the attached Phase 2 data, scores, keys, `results.jsonl`, or Stage B code files were modified.

## 3. Parameter Provenance

- **Measured:** `results.jsonl` SHA-256 is `5840178beea7276aa07eae0b50dd1ed76dc451f70aa82d019be77cc36e019ca8`.
- **Measured:** Every attached Stage B code file (`join.js`, `alcohol.js`, `fit.js`, `controls.js`) and input file (`reactions.json`, `scores-A.json`, `scores-B.json`, `key-A.json`, `key-B.json`) matches both `params.json` (`provenance.source_sha256`) and the hashes recorded inside `results.jsonl`.
- **Measured:** Static inspection in `test.js` confirmed that `sim.js` contains no hard-coded literal of `mu_a`, `sigma_a`, or `noise_sd`.

## 4. Test Output (`node params.js && node test.js`)

- **Measured:** Running `node test.js` exited with code `0` and `all_passed: true` across all checks.

| Check | Result | Key Measured Values |
|---|---|---|
| Determinism & Machine Invariants | **PASS** | API & CLI byte-identical (`cli_stdout_sha256`: `8d44338a...5af1`); `assessment` immutable; post-`HALT` `STEP` and missing-`HALT` programs rejected |
| Test 1: Data Fidelity (31 sessions, 217 steps) | **PASS** | `mu_a = 0.6003` in `[0.0013, 0.8591]`; `sigma_a = 0.9976` in `[0.8026, 1.1550]`; `m0_residual_sd = 1.2562` in `[1.0772, 1.5348]`; `within_session_sd = 1.3373` in `[1.1591, 1.6316]`; `slope_b = 0.0214` in `[-0.1102, 0.0382]` |
| Test 2: No Hidden Convergence (10,000 sessions, 200 bootstraps) | **PASS** | `M2_b = 0.00187`, 95% CI `[-0.00058, 0.00440]` (includes `0`); `M3_k = 0`, 95% CI `[0, 0]` (not significantly above `0`) |
| Test 3: Positive Control (broken build: `c = 2.0`, `k = 0.25`) | **PASS** | Broken build failed Test 2 as required: `M2_b = 0.05585`, 95% CI `[0.05295, 0.05942]` (excludes `0`); `M3_k = 0.07201`, 95% CI `[0.06307, 0.07951]` (`> 1e-6`) |
| Test 4: Provenance of Every Constant | **PASS** | All 10 source SHA-256 hashes match disk & `results.jsonl`; fresh `extractParams` matches `params.json` bit-for-bit; zero hard-coded constants in `sim.js` |

### Verbatim JSON Summary from `node test.js`

```json
{
  "all_passed": true,
  "tests": {
    "determinism_and_invariants": {
      "name": "Determinism & Machine Invariants",
      "passed": true,
      "api_byte_identical": true,
      "cli_byte_identical": true,
      "cli_stdout_sha256": "8d44338a131d2865c4d130d629a637cdde588b5aa75fc281c596e6e96f3c5af1",
      "assessment_immutable": true,
      "step_after_halt_rejected": true,
      "missing_halt_rejected": true
    },
    "test1_data_fidelity": {
      "name": "Test 1: Data Fidelity Against Phase 2 CIs",
      "passed": true,
      "n_sessions": 31,
      "n_steps_total": 217,
      "phase2_95ci": {
        "mu_a": [0.001288976749169445, 0.8590641198737131],
        "sigma_a": [0.8026323050454882, 1.1549833638642275],
        "m0_residual_sd": [1.0772026212833214, 1.534839036465542],
        "within_session_sd": [1.15909439667138, 1.631644926573311],
        "slope_b": [-0.11020363953654298, 0.038232896215144425]
      },
      "simulated": {
        "mu_a": 0.6002955680073421,
        "sigma_a": 0.9975565284423895,
        "m0_residual_sd": 1.2561729066091942,
        "within_session_sd": 1.3372738623732072,
        "slope_b": 0.021431219364083945
      },
      "checks": {
        "mu_a_in_ci": true,
        "sigma_a_in_ci": true,
        "m0_residual_sd_in_ci": true,
        "within_session_sd_in_ci": true,
        "slope_b_in_ci": true,
        "b_ci_matches_results_jsonl": true
      }
    },
    "test2_no_hidden_convergence": {
      "name": "Test 2: No Hidden Convergence (10,000 Sessions)",
      "passed": true,
      "n_sessions": 10000,
      "n_bootstraps": 200,
      "M2_b": 0.0018689166606394132,
      "M2_b_ci": [-0.0005774222818280476, 0.004404727048794907],
      "M3_k": 0,
      "M3_k_ci": [0, 0],
      "M3_c": -3,
      "checks": {
        "slope_ci_includes_0": true,
        "k_not_significantly_above_0": true
      }
    },
    "test3_positive_control": {
      "name": "Test 3: Positive Control (Broken Converging Build Must Fail Test 2)",
      "passed": true,
      "broken_params": { "c_broken": 2, "k_broken": 0.25 },
      "broken_build_test2_result": {
        "passed": false,
        "n_sessions": 10000,
        "n_bootstraps": 200,
        "M2_b": 0.05584729223682191,
        "M2_b_ci": [0.05294644049172348, 0.059416675020769395],
        "M3_k": 0.0720086866752974,
        "M3_k_ci": [0.06306986039693502, 0.07950745632072252],
        "M3_c": 2.613151525488716,
        "checks": {
          "slope_ci_includes_0": false,
          "k_not_significantly_above_0": false
        }
      },
      "broken_failed_test2_as_required": true
    },
    "test4_provenance": {
      "name": "Test 4: Provenance of Every Constant",
      "passed": true,
      "results_jsonl_sha256": "5840178beea7276aa07eae0b50dd1ed76dc451f70aa82d019be77cc36e019ca8",
      "constants": {
        "mu_a": 0.4300912644922736,
        "sigma_a": 1.0281167933859745,
        "noise_sd": 1.4292487789107169
      },
      "checks": {
        "all_disk_hashes_match_params_json": true,
        "stage_b_code_hashes_match_results_jsonl": true,
        "phase2_input_hashes_match_results_jsonl": true,
        "constants_match_fresh_extraction": true,
        "no_hardcoded_constants_in_sim_js": true
      }
    }
  }
}
```

## 5. Methodological Notes and Limits

- **Measured:** Using the shrunk `M0` per-video SD (`0.9915`) and biased `sqrt(M0.sse / N)` (`1.3381`) directly as generative parameters produced systematic downward bias when refitted by `fit.js:fitM0` (500-replicate Monte Carlo check: expected refitted `sigma_a = 0.9426` vs Phase 2 `0.9915`, expected refitted `M0` residual SD `1.2538` vs Phase 2 `1.3381`), whereas the unbiased one-way random-effects ANOVA variance components (`sigma_a = 1.0281`, `noise_sd = 1.4292`) recovered the Phase 2 `fitM0` quantities in expectation (`E[sigma_a] = 0.9860`, `E[M0 residual SD] = 1.3387`).
- **Measured:** All Phase 2 limits remain unchanged: the underlying dataset is observational, item order was producer-selected, scores come from auto-caption text, and `n` counts portions rather than alcohol units.
- **Hypothesis:** Because outputs are unbounded Gaussian draws around a session-level Gaussian draw, individual simulated readings can exceed the `[-3, +3]` integer scoring rubric of Phase 2; no clamping or bounding was added because `PREREGISTRATION-PHASE3.md` specifies `assessment + noise` without a bounding mechanic.
