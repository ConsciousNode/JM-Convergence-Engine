"""Stage A agreement, as preregistered in PREREGISTRATION-PHASE2.md.
Weighted kappa: the preregistration doesn't say which weighting, so both
linear and quadratic are reported."""
import json, hashlib, sys
def load(p): return json.load(open(p))
d = load("data/reactions.json")
src = hashlib.sha256(open("data/reactions.json","rb").read()).hexdigest()
out = {}
per = {}
for s in "AB":
    key = load(f"analysis/scoring/key-{s}.json"); sc = load(f"analysis/scoring/scores-{s}.json")
    assert key["source_sha256"] == src, "key/source hash mismatch"
    ids = [x["id"] for x in sc["scores"]]
    assert len(ids) == len(set(ids)) == len(key["key"]) and set(ids) == set(key["key"]), f"sheet {s}: missing/extra/dup ids"
    for x in sc["scores"]:
        v = x["score"]; assert v is None or (isinstance(v, int) and -3 <= v <= 3)
        per.setdefault(tuple(key["key"][x["id"]]), {})[s] = v
    out[f"problems_{s}"] = sc.get("problems", [])
both = [(r["A"], r["B"]) for r in per.values() if r["A"] is not None and r["B"] is not None]
n = len(both)
out["n_reactions"] = len(per)
out["null_A"] = sum(r["A"] is None for r in per.values()); out["null_B"] = sum(r["B"] is None for r in per.values())
out["null_both"] = sum(r["A"] is None and r["B"] is None for r in per.values())
out["null_one_only"] = sum((r["A"] is None) != (r["B"] is None) for r in per.values())
out["n_both_numeric"] = n
out["exact"] = sum(a == b for a, b in both) / n
out["within_1"] = sum(abs(a - b) <= 1 for a, b in both) / n
cats = range(-3, 4)
def kappa(power):
    pa = {c: sum(a == c for a, _ in both) / n for c in cats}; pb = {c: sum(b == c for _, b in both) / n for c in cats}
    w = lambda i, j: (abs(i - j) / 6) ** power
    obs = sum(w(a, b) for a, b in both) / n
    exp = sum(w(i, j) * pa[i] * pb[j] for i in cats for j in cats)
    return 1 - obs / exp
out["kappa_linear"] = kappa(1); out["kappa_quadratic"] = kappa(2)
big = []
for (vi, ri), r in sorted(per.items()):
    if r["A"] is not None and r["B"] is not None and abs(r["A"] - r["B"]) >= 3:
        rr = d["videos"][vi]["reactions"][ri]; big.append({"video": vi + 1, "t": rr["timestamp_seconds"], "item": rr["item"], "quote": rr["quote"], "A": r["A"], "B": r["B"]})
out["diff_ge_3"] = big
out["dropped_both_null"] = out["null_both"]
out["code_sha256"] = hashlib.sha256(open(__file__, "rb").read()).hexdigest()
out["input_sha256"] = {f: hashlib.sha256(open(f, "rb").read()).hexdigest() for f in ["data/reactions.json", "analysis/scoring/scores-A.json", "analysis/scoring/scores-B.json", "analysis/scoring/key-A.json", "analysis/scoring/key-B.json"]}
json.dump(out, open("analysis/scoring/agreement.json", "w"), indent=1, ensure_ascii=False)
print(json.dumps({k: v for k, v in out.items() if k not in ("input_sha256", "code_sha256")}, indent=1, ensure_ascii=False))
