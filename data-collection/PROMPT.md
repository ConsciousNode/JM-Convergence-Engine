# JM Convergence Engine — Data Collection Prompt (Neon)

*Committed as sent, before any results exist. This is the exact prompt used for Phase 1 data collection.*

---

**Task: James May tasting video — primary source identification and reaction data extraction**

You are a data logger. Your job is to find and extract raw data. Do not interpret, analyze, characterize, or summarize. Log what was said, when, about what.

---

## Phase 1: Find the videos

Search for every video in which James May tastes, drinks, or consumes a product and gives a verbal reaction.

Official sources only:
- James May's own YouTube channel(s)
- James May's Planet Gin channel
- Official BBC Top Gear channel
- Official Grand Tour / Amazon channels
- Official channels where James May appeared as a guest

Exclude: fan uploads, compilations, reaction videos, unofficial mirrors, any video where James May is not the primary taster.

Return: video title, channel name, URL, upload date, approximate runtime. Then stop and wait.

---

## Phase 2: Extract (after list is confirmed)

For each confirmed video, log every verbal reaction to consumption:

- Timestamp (MM:SS)
- Verbatim quote, or close paraphrase marked as such
- What he is tasting at that moment
- Number of distinct drinks/portions consumed so far at this timestamp
- Whether a palate cleanser was consumed immediately before (yes/no)

**Forbidden:** summarizing his impression, describing the arc, characterizing mood, smoothing contradictions. If he says two different things about the same product, log both.

---

## Output deliverables

**`reactions.json`** — full structured data: all reactions, all fields, all videos.

```json
{
  "videos": [
    {
      "title": "",
      "channel": "",
      "url": "",
      "date": "",
      "runtime_seconds": 0,
      "reactions": [
        {
          "timestamp_seconds": 0,
          "quote": "",
          "verbatim": true,
          "item": "",
          "drinks_consumed_so_far": 0,
          "palate_cleanser_before": false
        }
      ]
    }
  ]
}
```

**`summary.md`** — data inventory only. List of videos processed, total reaction count per video, runtime, upload date, any data quality notes (inaudible timestamps, unclear referents, reactions that couldn't be reliably attributed to a specific item). No characterization of James May's reactions. No interpretation.

**`verbatim_highlights.md`** — verbatim quotes only (no paraphrases). Include a quote if and only if: (1) it is James May's exact words, (2) he is making a clear evaluative statement about what he is tasting, and (3) the item being tasted is unambiguous. Format per line:

```
[video title | MM:SS | item] "quote"
```

Sorted by video. No commentary.
