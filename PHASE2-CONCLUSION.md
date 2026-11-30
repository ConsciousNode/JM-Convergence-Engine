# Phase 2 conclusion

*Written 2026-11-29 after stage B. Every number here comes from `analysis/stage-b/results.jsonl` and was reproduced exactly by Kehai's rerun (see `analysis/stage-b/KEHAI-CHECK.md`). `CONCEPT.md` is left as written: it records what we expected before the data came in.*

## Result

The hypothesis in `CONCEPT.md` (that James May converges to a fixed point, "actually quite lovely", helped along by alcohol) is **not supported by the data.** Every verdict below follows the preregistered rules.

| Test | Verdict | Measured |
|---|---|---|
| T1, order effect | **Contradicted** | b = −0.026, one-sided permutation p = 0.81 |
| T2, approach to a level | **Not supported** | k = 0.008, 95% CI [0, 0.037]. M3 does no better than M2 (Δ = 0.0000, CI [−0.003, 0.003]) |
| T3, alcohol factor | **Not supported** | M4 is worse than M3 (Δ = +0.012, CI [−0.015, 0.033]). Alcohol-free videos fitted alone: k ≈ 0 |
| T4, repeated items | **Not supported** | 47 pairs: 13 up, 21 down, 13 unchanged. Mean change −0.31, sign-test p = 0.94 |
| T5, edge cases | Reported | 10 videos end at ≤ −1. In 8 held-out videos, M0 or M1 beats M3 |

All three controls behaved as designed. The planted converging data was recovered with c and k inside their CIs. The planted no-trend data and the shuffled data both failed T1 and T2. The pipeline can detect convergence when it is present, and it found none in the real data.

## What the data supports

- **No order effect.** A flat level per video (M0, LOVO MAE 1.536) predicts about as well as any model with a trend (best: M2, 1.527). The M2 − M0 CI is [−0.028, 0.012], which includes 0.
- **Retasting does not make him warmer.** More pairs went down than up. The difference isn't significant in either direction.
- **The literal winner under the Phase 3 gate is M2**, with slope b = −0.026, CI [−0.110, 0.038]. That slope is indistinguishable from zero, so M2 is effectively a constant. The data does **not** support a downward trend either ("souring"). Building on one would replace one unsupported story with another.

## Limits (as preregistered)

- The data is observational. The order of items was chosen by the producers.
- Scores are one model's reading of auto-caption text. Two blind scorings agree well with each other, but no independent rater has scored them yet.
- n is the number of portions consumed, not units of alcohol.

## What carries forward to Phase 3

Only what was measured: a per-video starting level plus noise, with no fixed point, no trend and no alcohol term. See `PREREGISTRATION-PHASE3.md`.
