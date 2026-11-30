# Stage B: model fitting

*Sent once stage A's two scorings are in and their agreement has been reported. Attach: `data/reactions.json`, `analysis/scoring/scores-A.json`, `scores-B.json`, `key-A.json`, `key-B.json`, `PREREGISTRATION-PHASE2.md` (Stage A section and Stage B onwards).*

---

Build an analysis pipeline as **zero-dependency JavaScript runnable with Node** (no npm packages) and fit the attached data exactly as `PREREGISTRATION-PHASE2.md` specifies.

## What to build

1. `join.js`: joins the scores back to the reactions through the keys. Combine the two scorings as stage A specifies. Report the agreement statistics. Refuse to run if any id is missing or duplicated, or if `source_sha256` doesn't match `reactions.json`.
2. `alcohol.js`: labels each distinct item alcoholic yes/no/unknown **from its name only**, and writes the full list to `alcohol-labels.json`. Make the labelling rules explicit in the code.
3. `fit.js`: fits M0–M5 and runs T1–T5 with the seeds, permutation counts and bootstrap counts given in the preregistration.
4. `controls.js`: builds the planted positive control, the planted negative control and the shuffle control, and runs the *same* pipeline code on them.
5. `tables.js`: generates every table in `REPORT.md` from `results.jsonl`. No table or number may be typed by hand.
6. `results.jsonl`: one line per result, with the sha256 of the code and of the input files.

## Rules

- **Never** change the scores, the keys or `reactions.json`. If a requirement can't be met, or conflicts with another, say so in `REPORT.md` and leave the check failing.
- Do not predict, summarise or rank results anywhere in code, comments or docs before the scripts produce them.
- In `REPORT.md`, label every statement **Measured:** (from `results.jsonl`) or **Hypothesis:**. "Inconclusive" never means "equivalent".
- The verdict for each of T1–T5 uses the preregistered rule only. Quote the rule next to the verdict.
- If either planted control fails (the positive control isn't recovered, or the negative or shuffle control passes T1/T2), report that first and give **no** support verdicts on the real data.
- Do not describe anything as working unless a test exercises it.

## Tests (delivered, with their output)

1. The join refuses a sheet with one id removed, and one with a key whose hash has been altered.
2. The positive control recovers the planted c and k inside their 95% CIs.
3. The negative control and the shuffle control fail T1 and T2.
4. Determinism: two runs give byte-identical `results.jsonl`.
5. Leave-one-video-out never sees the held-out video while fitting (assert it).

## Report

`REPORT.md` covers:
- what was built;
- the agreement statistics;
- the control results;
- the M0–M5 table;
- T1–T5, each verdict next to its preregistered rule;
- the T5 edge-case list, in full;
- the full alcohol-label list.

Nothing beyond what the scripts measured.
