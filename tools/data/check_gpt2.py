#!/usr/bin/env python3
"""Runs GPT-2 small with plain numpy and compares its attention with what Pay Attention, level 7, ships. See README.md here.

    python3 tools/data/check_gpt2.py FOLDER            the attention patterns (seconds)
    python3 tools/data/check_gpt2.py FOLDER --ablate   also the counts with heads switched off (a minute or two)"""
import json, pathlib, sys
import numpy as np, regex as re
from safetensors.numpy import load_file
from shipped import shipped

F = pathlib.Path(sys.argv[1]); W = load_file(F / "model.safetensors"); vocab = json.loads((F / "vocab.json").read_text("utf8"))
SPACE = "\u0120"      # how GPT-2's vocabulary writes a leading space
START = 50256

def ln(x, p): m, v = x.mean(-1, keepdims=True), x.var(-1, keepdims=True); return (x - m) / np.sqrt(v + 1e-5) * W[p + ".weight"] + W[p + ".bias"]
def softmax(x): e = np.exp(x - x.max(-1, keepdims=True)); return e / e.sum(-1, keepdims=True)
def gelu(x): return 0.5 * x * (1 + np.tanh(np.sqrt(2 / np.pi) * (x + 0.044715 * x**3)))
def dense(x, p): return x @ W[p + ".weight"] + W[p + ".bias"]
def run(ids, off=()):
    T = len(ids); x = W["wte.weight"][ids] + W["wpe.weight"][:T]; later = np.triu(np.ones((T, T), bool), 1); att = []
    for l in range(12):
        q, k, v = (a.reshape(T, 12, 64).transpose(1, 0, 2) for a in np.split(dense(ln(x, f"h.{l}.ln_1"), f"h.{l}.attn.c_attn"), 3, -1))
        s = q @ k.transpose(0, 2, 1) / 8.0; s[:, later] = -1e10; a = softmax(s); att.append(a); o = a @ v
        for L, H in off:
            if L == l: o[H] = 0
        x = x + dense(o.transpose(1, 0, 2).reshape(T, 768), f"h.{l}.attn.c_proj"); x = x + dense(gelu(dense(ln(x, f"h.{l}.ln_2"), f"h.{l}.mlp.c_fc")), f"h.{l}.mlp.c_proj")
    return np.stack(att), ln(x, "ln_f") @ W["wte.weight"].T

got, ok = shipped("games/attend/gpt2-heads.js", "AT_GPT2"), True
for sen in got["sentences"]:
    a, _ = run([vocab[(SPACE if i else "") + w] for i, w in enumerate(sen["words"])]); worst = 0
    for (l, h), rows in zip(got["heads"], sen["heads"]):
        worst = max(worst, max(abs(100 * a[l][h][i][j] - v) for i, r in enumerate(rows) for j, v in enumerate(r)))
    ok &= worst <= 0.51; print(f"{sen['id']}: largest difference {worst:.2f} percentage points (rounding allows 0.5)")
if "--ablate" in sys.argv:
    words = [v for k, v in vocab.items() if re.fullmatch(SPACE + "[a-z]{3,8}", k)][:4000]
    for name, off in (("none", []), ("one", [[5, 5]]), ("five", got["without"]["fiveHeads"])):
        rng, hit = np.random.default_rng(1), []
        for _ in range(10):
            r = [int(v) for v in rng.choice(words, 20, replace=False)]; ids = [START] + r + r; out = run(ids, off)[1]
            hit += [int(out[t].argmax()) == ids[t + 1] for t in range(21, 40)]
        n = round(100 * np.mean(hit)); ok &= n == got["without"][name]; print(f"heads off {off}: {n}% right (shipped {got['without'][name]}%)")
print("same as shipped" if ok else "DIFFERENT from shipped"); sys.exit(not ok)
