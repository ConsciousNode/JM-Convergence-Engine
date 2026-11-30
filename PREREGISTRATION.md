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

## Phase 2 — Modeling (TBD after data is in hand)

Success criteria for the mathematical modeling phase will be defined here after Phase 1 is complete and the data shape is known. We cannot preregister a model fit before we know the data.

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
