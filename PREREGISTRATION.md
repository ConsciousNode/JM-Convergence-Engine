# Preregistration

*Committed before any data collection results exist. Following Kehai's spec methodology: what counts as success is defined here, in advance, and this file is not modified after data collection begins.*

---

## Phase 1 — Data Collection Success Criteria

Data collection (Phase 1) is successful if:

1. **Source completeness:** All official James May tasting videos have been identified. Official sources are: James May's own YouTube channel(s), James May's Planet Gin channel, official BBC Top Gear channel, official Grand Tour / Amazon channels, and officially documented guest appearances on other channels. Fan uploads, compilations, and unofficial mirrors are excluded.

2. **Extraction completeness:** Every verbal reaction to consumption in every confirmed video has been logged with: timestamp, verbatim quote or paraphrase (marked), item being tasted, drinks consumed so far (integer), palate cleanser before (yes/no).

3. **No interpretation:** The raw data contains no summary of James May's overall impression, no characterization of mood or trajectory, no smoothing of contradictions. Contradictory reactions about the same product are logged as separate entries.

4. **Deliverables present:** `reactions.json`, `summary.md`, and `verbatim_highlights.md` are all present and conform to the specified formats.

Data collection is **not** successful if:
- Any official video is omitted without documented reason
- Reactions are summarized rather than logged
- The arc or trajectory is described rather than the raw timestamped data

---

## Phase 2 — Modeling

**Phase 1 completed:** 2026-11-30. 33 videos, 302 reactions, all deliverables present. All success criteria met. Data quality notes document edge cases; contradictions logged without smoothing. Phase 1 verdict: **success.**

---

Now that the data shape is known (302 reactions, integer `drinks_consumed_so_far`, boolean `palate_cleanser_before`, verbatim quotes, `co_tasting` flag), Phase 2 success criteria can be defined.

Phase 2 (mathematical modeling) is successful if:

1. **Sentiment coding is explicit and preregistered.** Before any curve is fit, a coding scheme for reaction valence is committed. The scheme maps verbal reaction to a numeric score. The scheme is defined from first principles — not retrofitted to produce a clean curve.

2. **The function is fit, not chosen.** We do not start with "simulated annealing" or "logistic growth" and check fit. We code the data, plot the trajectory, and let the shape tell us what family of functions to fit.

3. **The g(t) question is answered.** Does `drinks_consumed_so_far` predict final-verdict convergence? We test this. If alcohol is not a significant predictor, we report that. The JM Convergence Engine does not require alcohol to be essential — it requires that we find out.

4. **The fixed point is located.** What is ε*? The attractor value that James May converges toward. This is a number — or a range — derived from the data, not assumed to be "actually not bad."

5. **Divergent cases are reported.** If James May does not converge on some items (genuine disgust that holds, genuine delight that holds), those are not excluded. They inform the basin of attraction.

6. **Deliverables:** `analysis/sentiment-coding.md` (the scheme, committed before scoring begins), `analysis/model-fit.md` (the fitted function, parameters, R², residuals), `analysis/convergence-report.md` (ε*, g(t) effect, basin, divergent cases).

Modeling is **not** successful if:
- Sentiment coding is defined after looking at the aggregate results
- A function family is chosen for elegance rather than fit
- Divergent cases are excluded without documented reason
- g(t) is assumed essential without being tested

What will not change regardless of what the data shows:
- We fit the actual function. We do not select a function we prefer and check if the data fits it.
- If the convergence pattern is weaker than expected, we report that.
- If edge cases exist where James May does not converge to the attractor, we report that.
- The architecture derives from the fitted function, whatever it is.

---

## Phase 3 — Architecture (TBD after modeling)

Success criteria for the architecture derivation phase will be defined here after Phase 2 is complete.

---

## Phase 4 — Software Suite (TBD after architecture)

Success criteria for the software suite will be defined here after Phase 3 is complete.

---

*Preregistered: 2026-11-29*
*Authors: Kham, Ed Interim (ConsciousNode SoftWorks)*
