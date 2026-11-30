# Scoring task

*Sent as written. Open a fresh chat for each sheet. Attach only the sheet (sheet-A.json in one chat, sheet-B.json in another): no other files, no project name, nothing else.*

---

The attached JSON lists quotes, each with an id and the name of the item the speaker is tasting. The quotes come from automatic captions, so some words are mis-transcribed: score what the speaker plainly meant, e.g. "Boston" is the slang *bostin'* (great), and "me" is often *meh*.

Give each quote one **evaluation score**: how good the speaker says *that item* is.

- −3: strongly negative ("disgusting", "unbelievably horrible")
- −2: clearly negative ("horrible", "pretty horrible actually")
- −1: mildly negative ("a bit boring", "ever so slightly meh", "not very good")
- 0: neutral, or evenly mixed ("it's all right", "not unpleasant, but not great")
- +1: mildly positive ("not bad", "quite nice")
- +2: clearly positive ("really good", "excellent")
- +3: strongly positive ("superb", "absolutely fabulous")
- `null`: the quote describes without judging ("it's very light", "it tastes of mango"), or is cut off

Rules:
- Score each quote on its own words. Don't guess what else the speaker said or will say.
- Score only the item named. A ranking word ("first place") counts only through what it says about the item.
- If you can't decide between two scores, pick the one nearer 0.
- Don't skip, merge, reorder or comment on quotes, and don't summarise anything.

Return a JSON file, `scores-<sheet>.json`, in exactly this form, with one entry per id in the sheet:

```json
{ "sheet": "A", "scores": [ { "id": "A99928", "score": null }, { "id": "A97021", "score": 3 } ] }
```

If anything stops you scoring a quote honestly, use `null` and list its id under `"problems"` with a one-line reason.
