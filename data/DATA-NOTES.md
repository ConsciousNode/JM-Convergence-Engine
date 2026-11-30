# Data notes for Phase 2

*Added after delivery by Kehai Interim. The three deliverables in this folder (`reactions.json`, `summary.md`, `verbatim_highlights.md`) are unchanged from what Neon delivered on 2026-11-29. These notes describe the data. They do not interpret James May's reactions.*

sha256 as delivered:
- `reactions.json` f2f171f28090…
- `summary.md` 951528d8cff4…
- `verbatim_highlights.md` f66b7095c874…

## Consistency checks (scripted, 2026-11-29)

- 33 videos and 302 reactions, which matches `summary.md`.
- All 302 reactions carry all six fields from the prompt's schema.
- Within every video, timestamps never go backwards or past the runtime, and `drinks_consumed_so_far` never decreases.
- All 252 lines in `verbatim_highlights.md` appear word for word as a `quote` in `reactions.json`.
- Video 19 (sausage sandwich) has 0 reactions. Neon's note says James doesn't taste either sandwich. This is logged on purpose, not missing data.

## 1. "Verbatim" means verbatim auto-captions

Every reaction is marked `verbatim: true`. The quotes come from YouTube's auto-captions, not from a human transcript, so they repeat the captions' mistakes. For example:

- "Boston" for *bostin'*;
- "me" for *meh*;
- "Dossville comma a bit" for *Dullsville, a bit*;
- "session engine" for *session gin*;
- "Riyena", "Ryina" and so on for *Ribena*.

Neon lists many of these per video in `summary.md` ("Data Quality Notes").

What this means for Phase 2:

- Any scoring of reactions has to read through caption errors. It shouldn't score the literal caption text.
- Use the caption-quirk lists in `summary.md` as an error key.
- The raw quotes stay as delivered. Corrections, if any, go in a separate derived file that keeps the original quote next to the corrected one.
- Auto-captions don't mark who is speaking. In the co-tasting videos Neon dropped lines it couldn't attribute to James (see the notes for videos 1, 11, 18, 23, 24, 30, 32). Some short lines in those videos may still be misattributed.

## 2. What `co_tasting` means in this data

`co_tasting: true` is set on **21** videos, not the 3 (#10, #32, #33) named in Neon's Phase 1 reply and in `../data-collection/video-list.md`. Kham's go-ahead said "keep the co-tasters (James May reactions only, co_tasting: true flag)". Neon applied the flag to every video where anyone other than James tastes on camera, which includes Lucy, Peter, Tom and others.

**Definition as delivered:** `co_tasting: true` means someone other than James May tastes on camera in the video. It does *not* mean James shares the main tasting role. Phase 2 should use this definition. If the narrower meaning is ever needed, add it as a separate field (e.g. `shared_primary_taster`), set for #10, #32 and #33.

## 3. Palate cleanser flags are a lower bound

`palate_cleanser_before` is true only where the transcript makes a sip explicit. Neon notes that more sips may happen silently, off-transcript (videos 2, 6, 8, 28). Treat `false` as "not confirmed", not as "confirmed absent".

## Still to do before Phase 2

- [x] Kham spot-checked several timestamps against the videos (2026-11-29): passed.
