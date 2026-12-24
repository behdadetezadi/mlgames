# Where the real data comes from

Development aids, not part of the games. Each script rebuilds a level's real data from the public source and compares it with the file
that ships. They change nothing. Needs Python 3 and Node; `pip install numpy pandas scikit-learn` for the loans, `numpy regex safetensors` for GPT-2.

| Run | Checks | Get the source from |
|---|---|---|
| `python3 tools/data/check_tables.py cars auto-mpg.data` | `games/descent/cars.js` | archive.ics.uci.edu/dataset/9 |
| `python3 tools/data/check_tables.py penguins penguins.csv` | `games/flock/penguins.js` | github.com/allisonhorst/palmerpenguins, `inst/extdata` |
| `python3 tools/data/check_tables.py digits optdigits.tra optdigits.tes` | `games/window/digits.js` | archive.ics.uci.edu/dataset/80 |
| `python3 tools/data/check_loans.py german.data` | `games/line/real-loans.js` | archive.ics.uci.edu/dataset/144 |
| `python3 tools/data/check_gpt2.py FOLDER [--ablate]` | `games/attend/gpt2-heads.js` | huggingface.co/openai-community/gpt2: `model.safetensors`, `vocab.json`, `merges.txt` |

The loan scores come from a fitted model, so another version of scikit-learn may move a score in its last digit; the script allows 0.2 points.
