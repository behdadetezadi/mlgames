# Practical AI

Four short browser games that put you inside the machine learning you already use. Each one has you do a step that code usually hides, and each one ends with the real system you just played.

| Sheet | Game | You do this | Real case at the end | Time |
|---|---|---|---|---|
| 01 | **Trace the Net** | The forward pass, loss, backpropagation and a gradient step, by hand. After each right answer the arithmetic is acted out on the network (numbers ride along the connections, multiply at each weight, add up at the neuron); **Solve for me** shows every answer one step at a time | every neural network learns this way (AlexNet, ResNet, GPT) | 20 min |
| 02 | **Call It** | Call TP, FP, TN or FN against computer opponents, using your printed deck | how a screening test is judged | 8 min |
| 03 | **Ask Around** | Classify points by their nearest neighbours: count votes, choose k, rescale features, weight votes, decide what to remember. Seven levels, each a small real-world case, the last on real patient data | finding "similar" in recommenders and diagnosis tools | 20 min |
| 04 | **Branch Out** | Grow a decision tree by cutting a scatter plot, then drop a new case down it and watch it take the path. Seven levels, each a case, the last on real patient data | explainable decisions (credit, triage), random forests | 15 min |

Every game opens with a short **briefing** (the idea, the formulas, a small figure), reopenable from the book icon. Ask Around and Branch Out also open every level with its **case**: who is being classified and why. When you solve a level, a line says where that exact trap shows up in the real world, and when you finish a game a card says **what you just did**.

## Look

The colours are the ones in the TU Delft *AI Case Studies* slide template (project *From Classroom to Reality*): navy `0C2340`, cyan `00A6D6`, orange `EC6842`, green `6CC24A`, yellow `FFB81C`, pink `EF60A3`, deep blue `0076A8`. Cyan is the main signal (class A, forward, focus), orange is class B and anything flowing backward, green is correct, yellow is a hint, pink is a wrong answer. The values live in `assets/css/tokens.css`. The two partner logos from the template, **TU Delft** and **Nationaal Kennisinstituut Onderwijs**, are in the home page footer and at the bottom of every "what you just did" card (`assets/brand/partners/`). The TU Delft logo is a vector, redrawn from the template's slide master as SVG.

The page itself is flat navy with no grid, grain or frame; the plots carry their own grid, and the side panel is a goal, two numbers, what you are inspecting, and the controls.

## Hosting

This is a plain static website: HTML, CSS and JavaScript, no build step, no framework, no server code, no accounts. Everything uses relative paths, so it works at the root of a domain and under a sub-path such as `username.github.io/practical-ai/`. Nothing leaves the browser; progress is saved in each student's own `localStorage`. The only things that are not static files are the optional helper scripts for trying it locally.

You upload **`index.html`, `assets/` and `games/`**. Not the rest: `card-printer-export.pdf` is 187 MB, `hosted/` and `slides/` are not part of the site.

| Host | What to do |
|---|---|
| **GitHub Pages** | Push this folder to a repository. `.github/workflows/pages.yml` publishes only the site on every push to `main`; switch it on once under Settings, Pages, Source: GitHub Actions. |
| **Netlify** | Drag a folder holding just `index.html`, `assets/` and `games/` onto app.netlify.com/drop. Or connect the repository and set the publish directory to `.`. |
| **Cloudflare Pages** | Connect the repository, no build command, output directory `/`. |
| **A university web space** | Copy the same three items to the web folder. |

To try it on your own machine, on any OS, from this folder:

```
python -m http.server 8000      (Windows: py -m http.server 8000)
```

then open `http://localhost:8000/`. `serve.py` does the same with caching switched off, which is handy while editing (`py -3 serve.py` or `python3 serve.py`, port 5180). The old `play.bat` is gone: it only worked on Windows. Opening `index.html` straight from disk without a server is untested.

Needs a current Chrome, Edge, Firefox or Safari. Works on phones; laptops are the intended screen.

## For instructors

- **One deck for the whole room (Call It).** The deck is seeded: same seed, same cards in the same order, same opponent slips. On the home page, *Running it in class* builds a link; the game's setup screen has *Copy class link* too. Parameters: `cards` (8 to 104, default 17), `bots` (1 to 4, default 3), `level` (easy, medium, hard), `seed`. Example: `games/confusion/index.html?cards=17&bots=3&level=medium&seed=week3`.
- **Open everything.** Add `?unlock=all` to Trace the Net, Ask Around or Branch Out to unlock every level, for demos from the front. The home page also has an *Open every level* button that does it for that browser.
- **Where each game fits.** Trace the Net after backpropagation. Call It directly before accuracy, precision and recall. Ask Around with k-nearest neighbours and overfitting. Branch Out with decision trees and overfitting.
- **Progress** is saved per browser in `localStorage`. *Reset progress* on the home page clears it. Progress saved under the old name (Epoch) is not carried over.

### What each game is built to teach, and a debrief question

- **Trace the Net.** The tutorial (one neuron) shows, for every step, the general formula, the amounts it needs, the formula with the amounts plugged in, and the reason. From there the scaffolding fades: levels 1 to 3 show the general formula and the amounts, levels 4 and 5 only the general formula, level 6 only the name of the quantity. Level 4 is a full 2-2-1 backprop; level 5 makes a hidden neuron collect gradients from two outputs; level 6 contains a dead ReLU. Each solved level names the real thing it is a small version of. *Ask:* why is the gradient of w₃ zero in level 6?
- **Call It.** Opponents each fail differently: Pete ignores the prediction, Otto trusts it blindly, Rhea swaps True and False, Prof. Prior is slow and careful. The debrief shows the player's own 4×4 matrix, the model's 2×2 on the dealt cards, and previews accuracy, precision, recall and F1. *What you just did* gives the worked example of a 99%-accurate test for a rare disease. *Ask:* which cell would you want empty for a cancer screening model? For a spam filter?
- **Ask Around** (every level has a short *what to do* list that ticks itself off, a *what am I looking at?* legend for the plot, and plain names for the scores: *practice score* is leave-one-out accuracy; the pointer shows the nearest neighbours of any spot, with distances, the vote and the arithmetic). 1 *Which playlist?* count the votes by hand (k = 3). 2 *Does the plug fit?* choose k on XOR-shaped data with 12% wrong labels; k = 1 scores 100% on itself, so the guide is leave-one-out and the judge is hidden test points (two looks). 3 *Who upgrades?* age in years against income in pounds: standardise. 4 *Who leaves?* a useless feature (customer ID): turn its weight down. 5 *Catch the fraud?* a rare class that equal votes swallow: smaller k or distance-weighted votes, judged on accuracy and recall. 6 *A smartwatch.* remember only 12 of 90 points and match a greedy bot. 7 *Real patients.* real data (see below): standardise, choose k, and find at least 80% of the malignant cases. *Ask:* why is training accuracy always 100% at k = 1? Why did the raw model miss most cancers in level 7?
- **Branch Out.** Cuts snap to CART thresholds; the Gini arithmetic is shown live; axes and thresholds are in the case's real units (links in an email, debt ratio in %). 1 *Is it spam?* one cut. 2 *Who will cancel?* choosing where to cut next. 3 *Two light switches* is XOR: every first cut has near-zero gain. 4 *Will the loan be repaid?* noisy labels, judged on hidden points. 5 *Will the student pass?* a diagonal boundary needs a staircase. 6 *Two bird species* interlocking crescents against a greedy bot. 7 *Real patients*: real data, at most 3 leaves. The side panel opens with a **gain card** for the cut under the pointer: the gain as a number and a meter against the best cut in that region, a verdict (best, good, weak, useless), and the mixed-ness before and after; each cut in the tree shows its gain. **Drop a case** (button, key N) sends a new case down your tree one question at a time, then reveals whether the tree was right. *Ask:* what is the cost of looking at the test set twice?

### Real data

Level 7 of Ask Around and Branch Out use real measurements from the UCI **Breast Cancer Wisconsin (Diagnostic)** data set (Wolberg, Street and Mangasarian, 1995; CC BY 4.0): 569 biopsies, here a sample of 200 for Ask Around and 190 for Branch Out, two of the 30 measurements each, in `assets/js/real-data.js`. Everything else is simulated, and every level says which it is. Two numbers quoted in the end-of-game card were checked for this game, not taken from a paper: k-nearest neighbours with k = 5 on all 30 standardised measurements of all 569 patients gets 97.0% right (leave-one-out) and finds 93.4% of the malignant cases. The other real figures (AlexNet, ResNet-50, GPT-3, the card-fraud data set, the 3.4% label-error study, Hart 1968, Amazon 2003) are public facts quoted from memory of the sources; check them against the originals before using them in a paper.

## The Call It deck

The 104 picture cards were extracted from `card-printer-export.pdf` (128 fronts: 104 picture cards plus 24 response cards; only the pictures are used here), resized to at most 880 px and saved as WebP (5.8 MB total).

- Each card's label was **verified by eye**. 25 of 26 themes follow the order TP, TN, FP, FN. The *Cleaning mop* theme (cards 93 to 96) is ordered FP, FN, TP, TN, and the data reflects that. `games/confusion/deck.js` holds id, theme, prediction, truth, label and a caption for every card. The split is exactly 26 of each outcome.
- The two code-snippet decks (*Bug*) print a mirrored copy of the code for table readability; the digital cards keep only the upright copy.
- The response card colours are sampled from your print: green means the model was right, red means it was wrong; strong means really positive, pale means really negative.
- Only `card-printer-export.pdf` was in the folder, so that is what was used.

## Folder map

```
index.html            the home page (live viewer, progress, class-link builder, partner logos)
serve.py              optional local server with caching off
.github/workflows/    pages.yml, publishes the site to GitHub Pages
assets/css/           tokens.css (the palette), base.css, hub.css
assets/js/            core.js (rng, sound, modal, expression parser, briefing player), cases.js (end-of-game cards),
                      real-data.js (the real patient samples), hub.js, icons.js, pai-fx.js
assets/cards/         the 104 picture cards (WebP)
assets/fonts/         Bricolage Grotesque, JetBrains Mono (self-hosted)
assets/vendor/katex/  KaTeX 0.16 for the formulas
assets/brand/         svg/ and png/: the Practical AI lockups, mark, app icon and one icon per game;
                      partners/: TU Delft (SVG) and Nationaal Kennisinstituut Onderwijs (PNG), colour and white
games/backprop/       engine.js (step generator), levels.js, net.js (network drawing and camera), briefing.js, game.js
games/confusion/      deck.js, confusion.js
games/knn/            engine.js, levels.js (seven cases), briefing.js, game.js
games/branch/         tree.js (CART), levels.js (seven cases), briefing.js, branch.js
slides/               practical-ai-cases-template.pptx: the TU Delft AI Case Studies template, unchanged
                      (archive/ holds the earlier Epoch-styled version, safe to delete)
tools/                make_brand.py (writes the logo SVGs), check_knn_levels.js, layout_audit.js,
                      build_hosted.py (legacy: only for the parked claude.ai copy)
hosted/               frozen snapshot behind the parked claude.ai copy, still called Epoch (safe to delete)
licenses/             third-party licence texts
```

## Extending it

- **Trace the Net:** add an object to `games/backprop/levels.js` (inputs, layers with `W` and `b`, activation, target, learning rate, decimals, and a `scaffold`). Add its real-case line to `REAL` in `game.js`. Check the maths with a finite-difference gradient check.
- **Ask Around:** add an object to `games/knn/levels.js`: a seeded `gen(rng)` returning `train` and `test` (and `mystery` for a by-hand level), a `mode` (`calls`, `tune` or `keep`), the `levers`, a `goal`, and a `case` (`title`, `names` for the two classes, `plural`, `noun`, `story`, `real`, `simulated`). `node tools/check_knn_levels.js` checks that the starting settings fail each goal and the settings the hint finds pass it. Try other seeds too, not one lucky draw.
- **Branch Out:** add a generator to `games/branch/levels.js` with a `case` that also names the two axes (`axes.x` and `axes.y`: `name`, `short`, `lo`, `hi`, `dec`). The plane is always -3 to 3 inside; `lo` and `hi` only change what the player sees. Calibrate the goal against `TR.greedy(train, leaves)`.
- **Briefings:** each game's `briefing.js` is a list of pages: a kicker, a title, a short body, formulas written as TeX and an optional figure. Keep a formula short enough to fit a phone.
- **Call It:** to add cards, add pictures and entries to `deck.js`. Keep four labels per theme.
- **Logos:** `py -3 tools/make_brand.py` rewrites the SVGs (needs fontTools and Arial Bold). The PNGs were exported from them with Edge.

## Layout at different sizes

Nothing overlaps at laptop, tablet, phone and phone-on-its-side sizes, and when the page is zoomed. Panels are a scrolling area above a pinned action bar, the page itself never scrolls, and formulas shrink until they fit. `tools/layout_audit.js` is the check: load it into any page (the file's header says how), resize the window and call `__audit()`. After the Practical AI changes it was run on Ask Around level 7 and Branch Out level 3 at 375×812 and on the home page at 375×812, with no issues. The earlier full sweep (every level, seven sizes) predates these changes and has not been repeated.

## Not verified

- Sound is synthesized with the Web Audio API and has not been listened to on real speakers.
- Touch behaviour was checked at phone width in a desktop emulator, not on physical devices.
- The games have not been played by students. Ask Around's and Branch Out's goals were tuned by simulation in Node; level 7 of each was checked the same way, and a goal may need a nudge after a first class.
- The network animation was checked by running every step of every Trace the Net level with it switched on (no errors) and by sampling the frames of one step; it was not watched on a real device. Solve for me was driven by script through a whole level.
- Branch Out level 7 is easy by design: two cuts reach about 92% on the hidden patients. The lesson is that a short, readable rule is nearly as good as a long one.
- Hosting on GitHub Pages, Netlify or Cloudflare has not been done from this folder. The workflow file was written, not run.
- Opening the files straight from disk (no server) was not tested.
- The slide template is the unchanged original file, so what was checked about the earlier restyled version no longer applies.

## Credits and licences

Fonts: Bricolage Grotesque and JetBrains Mono (SIL OFL 1.1). Formulas: KaTeX (MIT). Icons: Lucide (ISC). Shader ground: taste-skill effects by Leonxlnx (MIT). Real patient data: UCI Breast Cancer Wisconsin (Diagnostic), CC BY 4.0. Card pictures: from the course's printed deck. TU Delft and Nationaal Kennisinstituut Onderwijs logos: taken from the project's slide template as the funder acknowledgement; they remain the property of their owners. Licence texts are in `licenses/`.
