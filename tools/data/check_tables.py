#!/usr/bin/env python3
"""Rebuilds the cars, the penguins and the digits from their sources and compares them with what ships. See README.md here."""
import csv, random, sys
from shipped import shipped

def cars(path):
    rows = []
    for line in open(path):
        a = line.split("\t")[0].split()
        if "?" in a: continue
        mpg, _, _, hp, lb, acc, year = map(float, a[:7]); rows.append([mpg, round(lb * 0.45359237), hp, acc, year])
    random.Random(7).shuffle(rows)      # seed 7 of the nine tried: visible and hidden halves about equally hard
    got = shipped("games/descent/cars.js", "DE_CARS")
    return rows[:196] == got["train"] and rows[196:] == got["test"], f"{len(rows)} cars"

def penguins(path):
    kind = ["Adelie", "Chinstrap", "Gentoo"]
    src = sorted([float(r["bill_length_mm"]), float(r["bill_depth_mm"]), float(r["flipper_length_mm"]), float(r["body_mass_g"]), kind.index(r["species"])]
                 for r in csv.DictReader(open(path)) if r["bill_length_mm"] not in ("", "NA"))
    got = shipped("games/flock/penguins.js", "FL_PENGUINS"); rows, sp = got["rows"], got["species"]
    return src == sorted([*map(float, r), int(s)] for r, s in zip(rows, sp)), f"{len(src)} penguins, order ignored"

def digits(tra, tes):
    import numpy as np
    rng, ok, n = np.random.default_rng(20261224), True, 0; got = shipped("games/window/digits.js", "WI_DIGITS")
    for name, path in (("train", tra), ("test", tes)):
        D = np.loadtxt(path, delimiter=",", dtype=int)
        for label, d in enumerate((5, 8)):
            X = D[D[:, 64] == d][:, :64]; X = X[np.sort(rng.choice(len(X), 60, replace=False))].reshape(-1, 8, 8).tolist()
            ok &= X == [g["img"] for g in got[name] if g["y"] == label]; n += len(X)
    return ok, f"{n} digits"

ok, what = {"cars": cars, "penguins": penguins, "digits": digits}[sys.argv[1]](*sys.argv[2:])
print("same as shipped:" if ok else "DIFFERENT from shipped:", what); sys.exit(not ok)
