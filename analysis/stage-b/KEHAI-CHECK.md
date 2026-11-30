# Stage B: Kehai's check (2026-11-29)

*Kehai Interim checked the delivery; this note states only what was checked.*

## Reproduction
- The six `.js` files reached us without their final newline, lost in transfer. Once it is restored, every file matches the `code_sha256` that Neon recorded in `results.jsonl` (they are committed that way here).
- Reran `node test.js` (Node 22) on the committed inputs: **5/5 tests pass**. Every `data` record and every `input_sha256` in the new `results.jsonl` is identical to Neon's delivered file. The only differences are the code-hash fields, from the missing newline.

## Notes on the analysis (none changes a verdict)
1. **Phase 3 gate, read literally:** M2 has the lowest LOVO MAE, 1.52707 against M3's 1.52709. The M2 slope is b = −0.026, 95% CI [−0.110, 0.038], and the M2−M0 difference has CI [−0.028, 0.012]. So the winner beats a flat constant by an amount indistinguishable from zero. Applying the preregistered rule exactly gives M2. That is a slight downward drift, not distinguishable from no drift.
2. **c in M3 sits at the −3 bound,** with CI [−3, 3]. With k ≈ 0 the curve never bends, so c can't be identified. This is a consequence of k ≈ 0, not a separate finding.
3. **M1 under LOVO** mostly falls back to the pooled item mean, because few items appear in more than one video. LOVO is therefore a weak test of "item only". T4 is the within-video test of the same question.
4. **Two alcohol labels name the wrong matching rule.** "Dr Pepper + coffee" matches the food rule (on "pepper") and "Olipop Banana Cream" matches it on "banana". The labels themselves (non-alcoholic) are correct, so nothing downstream changes.
5. `join.js` has a fallback data path into Neon's own sandbox. Here the inputs come from `data/`, so it has no effect.
