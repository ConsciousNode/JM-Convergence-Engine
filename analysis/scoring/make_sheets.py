"""Blind scoring sheets for Phase 2, stage A.
Each sheet holds only an opaque id, the quote and the item, in shuffled order:
no video, timestamp, drink count or palate flag. Two sheets with different
seeds and different ids, for two independent scorings. The keys (id -> video
index, reaction index) stay here and are never attached to a scoring chat."""
import json, random, hashlib, sys
src = sys.argv[1] if len(sys.argv) > 1 else "data/reactions.json"
raw = open(src, "rb").read()
d = json.loads(raw)
rows = [(vi, ri, r["quote"], r["item"]) for vi, v in enumerate(d["videos"]) for ri, r in enumerate(v["reactions"])]
for name, seed in (("A", 20261129), ("B", 51120429)):
    rng = random.Random(seed)
    order = rows[:]; rng.shuffle(order)
    ids = rng.sample(range(10000, 99999), len(order))
    sheet = [{"id": f"{name}{i}", "item": it, "quote": q} for i, (_, _, q, it) in zip(ids, order)]
    key = {f"{name}{i}": [vi, ri] for i, (vi, ri, _, _) in zip(ids, order)}
    json.dump({"sheet": name, "items": sheet}, open(f"analysis/scoring/sheet-{name}.json", "w"), ensure_ascii=False, indent=1)
    json.dump({"source_sha256": hashlib.sha256(raw).hexdigest(), "seed": seed, "key": key}, open(f"analysis/scoring/key-{name}.json", "w"), indent=0)
    print(name, len(sheet))
