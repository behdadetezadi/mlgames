#!/usr/bin/env python3
"""Refits the loan model of Draw the Line, level 7, and compares its scores with what ships. See README.md here.

Each loan is scored by a logistic regression that did not see that loan (10 folds). The model is not given age (a13), the combined
sex-and-marital-status column (a9) or the foreign-worker column (a20). The halves are matched on outcome, age group and score."""
import sys
import numpy as np, pandas as pd
from sklearn.compose import make_column_transformer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from shipped import shipped

d = pd.read_csv(sys.argv[1], sep=" ", header=None); d.columns = [f"a{i}" for i in range(1, 22)]
bad, young = (d.a21 == 2).astype(int), (d.a13 <= 25).astype(int)
num, drop = ["a2", "a5", "a8", "a11", "a16", "a18"], ["a9", "a20", "a13", "a21"]
cat = [c for c in d.columns if c not in num + drop]
model = make_pipeline(make_column_transformer((StandardScaler(), num), (OneHotEncoder(handle_unknown="ignore"), cat)), LogisticRegression(C=0.3, max_iter=3000))
p = cross_val_predict(model, d, bad, cv=StratifiedKFold(10, shuffle=True, random_state=0), method="predict_proba")[:, 1]
rng, half = np.random.RandomState(3), np.zeros(len(d), int)
for a in (0, 1):
    for b in (0, 1):
        ix = np.where((bad == a) & (young == b))[0]; ix = ix[np.argsort(p[ix])]
        for k in range(0, len(ix) - 1, 2): half[ix[k + rng.randint(2)]] = 1
s = np.clip(np.round(p * 100, 1), 0.1, 99.9)
print(f"{len(d)} loans, {bad.mean():.0%} bad, AUC {roc_auc_score(bad, p):.3f}")
got, ok = shipped("games/line/real-loans.js", "LN_LOANS"), True
for h, name in enumerate(("train", "test")):
    mine = sorted((int(1 - young[i]), int(bad[i]), float(s[i])) for i in np.where(half == h)[0]); theirs = sorted((r["g"], r["y"], r["s"]) for r in got[name])
    same = len(mine) == len(theirs) and all(a[:2] == b[:2] and abs(a[2] - b[2]) <= 0.2 for a, b in zip(mine, theirs)); ok &= same
    print(name, "same as shipped" if same else "DIFFERENT from shipped", len(mine))
sys.exit(not ok)
