# Practical AI

Ten short browser games that put you inside the machine learning you already use. Each one has you do a step that code usually hides, and each one ends with the real system you just played.

**Play it:** https://behdadetezadi.github.io/mlgames/

| Sheet | Game | You do this | Real case at the end | Time |
|---|---|---|---|---|
| 01 | **Trace the Net** | The forward pass, loss, backpropagation and a gradient step, by hand | Every neural network learns this way (AlexNet, ResNet, GPT) | 20 min |
| 02 | **Call It** | Call TP, FP, TN or FN against computer opponents, using your printed deck | How a screening test is judged | 8 min |
| 03 | **Ask Around** | Classify points by their nearest neighbours: count votes, choose k, rescale features, weight votes, decide what to remember. Seven levels, the last on real patient data | Finding "similar" in recommenders and diagnosis tools | 15 min |
| 04 | **Branch Out** | Grow a decision tree by cutting a scatter plot, then drop a new case down it. Seven levels, the last on real patient data | Explainable decisions (credit, triage), random forests | 12 min |
| 05 | **Roll Downhill** | Gradient descent: choose the learning rate, roll the ball, scale the features, use momentum and mini-batches. The last level fits real cars | The recipe that trained AlexNet | 15 min |
| 06 | **Find the Flock** | k-means: drop centres, assign, move, choose k, escape a bad start. The last level groups real penguins | Customer segments, image palettes | 15 min |
| 07 | **Slide the Window** | Convolution: work out cells by hand, paint filters, set stride and padding, pool. The last level reads real handwriting | How a network sees (LeNet, AlexNet) | 18 min |
| 08 | **Pay Attention** | Attention: dot products, softmax, queries, positions, the causal mask, two heads. The last level opens real heads of GPT-2 | The step inside nearly every large language model | 18 min |
| 09 | **Learn by Doing** | Q-learning: update by hand, explore, discount, survive a cliff, design a reward. In the last level a noughts-and-crosses player trains in your browser | Reward hacking, AlphaGo Zero | 18 min |
| 10 | **Draw the Line** | Drag a threshold through a crowd: costs, ROC curves, base rates, two groups. The last level uses real loans | Who pays for a model's mistakes, and what fair can mean | 15 min |

Every game opens with a short **briefing** (the idea, the formulas, a small figure), reopenable from the book icon. Every game except Trace the Net and Call It also opens each level with its **case**: who is being classified and why. Solving a level shows where that exact trap turns up in the real world, and finishing a game shows a card that says **what you just did**.

There is nothing to install and no account: it is a static website, and nothing leaves the browser. Progress is saved in each student's own browser (`localStorage`). It needs a current Chrome, Edge, Firefox or Safari and works on phones; laptops are the intended screen. [`Practical AI what it includes.pdf`](Practical%20AI%20what%20it%20includes.pdf) is a 12-page overview of the first four games.

## Run it

- **Online.** The site above is published by GitHub Pages. `.github/workflows/pages.yml` deploys `index.html`, `teach.html`, `assets/` and `games/` on every push to `main` (switched on under Settings, Pages, Source: GitHub Actions). Nothing else in the repository is part of the site.
- **On your machine,** from this folder: `python -m http.server 8000` (Windows: `py -m http.server 8000`), then open http://localhost:8000/. `serve.py` does the same with caching switched off, which is handy while editing: `python3 serve.py` or `py -3 serve.py`, port 5180 unless you pass another. Use a server; opening `index.html` straight from disk was not tested.
- **Somewhere else.** Upload `index.html`, `teach.html`, `assets/` and `games/` to any static host. Everything uses relative paths, so it works at the root of a domain and under a sub-path such as `behdadetezadi.github.io/mlgames/`.
  - *Netlify:* drag a folder holding just those four items onto app.netlify.com/drop, or connect the repository and set the publish directory to `.`.
  - *Cloudflare Pages:* connect the repository, no build command, output directory `/`.
  - *A university web space:* copy the same four items to the web folder.

## Look

The colours are the ones in the TU Delft *AI Case Studies* slide template (project *From Classroom to Reality*): navy `0C2340`, cyan `00A6D6`, orange `EC6842`, green `6CC24A`, yellow `FFB81C`, pink `EF60A3`, deep blue `0076A8`. They live in `assets/css/tokens.css`. Cyan is the main signal (class A, forward, focus), orange is class B and anything flowing backward, green is correct, yellow is a hint, pink is a wrong answer.

The template's two partner logos, **TU Delft** and **Nationaal Kennisinstituut Onderwijs**, are in the home page footer and at the bottom of every *what you just did* card (`assets/brand/partners/`). The TU Delft logo is a vector, redrawn from the template's slide master as SVG. The page is flat navy; the plots carry their own grid, and the side panel holds a goal, two numbers, what you are inspecting, and the controls.

## For instructors

**Start at the [instructor page](https://behdadetezadi.github.io/mlgames/teach.html)** (`teach.html`): four course paths, and for every game a timed plan, debrief questions with answers, the usual mistake, a printable worksheet with an answer page, and a link builder for a single level.

- **Progress codes.** *Make my progress code* on the home page puts a student's name, the date and their stars into one line of text. Paste a class's codes into the instructor page and you get a table and a CSV file. No server is involved. The code has a checksum against typing and copying errors, but it is not a signature: a student could write one by hand, so use it for participation, not for a grade that matters.

- **Without a mouse.** Every game can be played from the keyboard; press Tab to reach the plot. Trace the Net and Call It are typed answers and buttons. In Ask Around and Branch Out, Tab to the plot. In Branch Out the arrow keys step the dashed cut from one possible threshold to the next, X or Y turns it, and Enter cuts. In Ask Around the arrow keys move the question (Shift for bigger steps). On the levels where you pick points, the arrows jump to the next point in that direction, and Enter calls it or remembers / forgets it. Escape clears. The game shortcuts (U undo, H hint, Enter test) leave a focused button or field alone, so Enter on a button only presses that button.
- **One deck for the whole room (Call It).** The deck is seeded: the same seed gives the same cards in the same order and the same opponent slips. On the home page, *Running it in class* builds a link; the game's setup screen has *Copy class link* too. Parameters: `cards` (8 to 104, default 17), `bots` (1 to 4, default 3), `level` (easy, medium, hard), `seed`. Example: `games/confusion/index.html?cards=17&bots=3&level=medium&seed=week3`.
- **Open everything.** Add `?unlock=all` to any game with levels to unlock every level (`?level=5&unlock=all` goes straight to one), for demos from the front. The home page also has an *Open every level* button that does it for that browser.
- **Progress** is saved per browser. *Reset progress* on the home page clears it.

### What each game teaches, with a debrief question

**Trace the Net.** The tutorial (one neuron) shows every step as the general formula, the amounts it needs, the formula with the amounts plugged in, and the reason. From there the scaffolding fades: levels 1 to 3 show the general formula and the amounts, levels 4 and 5 only the general formula, level 6 only the name of the quantity. Level 4 is a full 2-2-1 backprop, level 5 makes a hidden neuron collect gradients from two outputs, and level 6 contains a dead ReLU. After each right answer the arithmetic is acted out on the network (numbers ride along the connections, multiply at each weight, add up at the neuron), and **Solve for me** shows every answer one step at a time. Each solved level names the real thing it is a small version of.

*Ask:* why is the gradient of w₃ zero in level 6?

**Call It.** Opponents each fail differently: Pete ignores the prediction, Otto trusts it blindly, Rhea swaps True and False, Prof. Prior is slow and careful. The debrief shows the player's own 4×4 matrix and the model's 2×2 on the dealt cards, and previews accuracy, precision, recall and F1. *What you just did* works through a 99%-accurate test for a rare disease.

*Ask:* which cell would you want empty for a cancer screening model? For a spam filter?

**Ask Around.** Every level has a *what to do* list that ticks itself off, a *what am I looking at?* legend for the plot, and plain names for the scores: *practice score* is leave-one-out accuracy. The pointer shows the nearest neighbours of any spot, with distances, the vote and the arithmetic.

1. *Which playlist?* Count the votes by hand (k = 3).
2. *Does the plug fit?* Choose k on XOR-shaped data with 12% wrong labels. k = 1 scores 100% on itself, so the guide is leave-one-out and the judge is hidden test points (two looks).
3. *Who upgrades?* Age in years against income in pounds: standardise.
4. *Who leaves?* A useless feature (customer ID): turn its weight down.
5. *Catch the fraud?* A rare class that equal votes swallow: smaller k or distance-weighted votes, judged on accuracy and recall.
6. *A smartwatch.* Remember only 12 of 90 points and match a greedy bot.
7. *Real patients.* Real data (see below): standardise, choose k, and find at least 80% of the malignant cases.

*Ask:* why is training accuracy always 100% at k = 1? Why did the raw model miss most cancers in level 7?

**Branch Out.** Cuts snap to CART thresholds, the Gini arithmetic is shown live, and axes and thresholds are in the case's real units (links in an email, debt ratio in %). The side panel opens with a **gain card** for the cut under the pointer: the gain as a number and a meter against the best cut in that region, a verdict (best, good, weak, useless), and the mixed-ness before and after. Each cut in the tree shows its gain. **Drop a case** (button, key N) sends a new case down your tree one question at a time, then reveals whether the tree was right.

1. *Is it spam?* One cut.
2. *Who will cancel?* Choosing where to cut next.
3. *Two light switches* is XOR: every first cut has near-zero gain.
4. *Will the loan be repaid?* Noisy labels, judged on hidden points.
5. *Will the student pass?* A diagonal boundary needs a staircase.
6. *Two bird species.* Interlocking crescents against a greedy bot.
7. *Real patients.* Real data, at most 3 leaves. It is easy by design: two cuts reach about 92% on the hidden patients, and the lesson is that a short, readable rule is nearly as good as a long one.

*Ask:* what is the cost of looking at the test set twice?

**Roll Downhill.** *One Knob* (a step by hand), *Too Fast* (overshoot and divergence), *Fit a Line* (two weights, one landscape), *The Long Valley* (scaling), *Two Valleys* (local minima, momentum), *Noisy Steps* (mini-batches, decay), *Real Cars* (judged on hidden cars).

*Ask:* your loss goes up at every step. What do you change first?

**Find the Flock.** *By Hand*, *How Many?* (choosing k), *A Bad Start* (k-means++), *Metres or Kilometres* (units), *Rings* (the right feature), *Eight Crayons* (colours of a picture), *Real Penguins* (do the groups match the species?).

*Ask:* k-means gives you three groups. Does that prove there are three kinds?

**Slide the Window.** *Do the Sum*, *Find the Door Posts* (edges), *Name That Filter*, *Make It Fit* (stride and padding, ending on AlexNet's first layer), *Shaky Camera* (pooling), *A Bigger View* (receptive fields on a weight budget), *Real Handwriting* (judged on people the filters never saw).

*Ask:* why should the nine weights of an edge detector add up to zero?

**Pay Attention.** *Who Is It?* (query and key), *Soft Choice* (softmax and √d), *One Arrow* (one query for many sentences), *Who Bites Whom?* (positions), *No Peeking* (the causal mask), *Two Heads* (an induction circuit), *Real Heads* (five heads of GPT-2 small).

*Ask:* a head puts 80% of its weight on one word. Is that why the model gave its answer?

**Learn by Doing.** *First Steps* (two updates by hand), *Three Machines* (explore or exploit), *Near or Far* (discount), *Slippery Floor* (learning rate), *The Cliff* (Q-learning against SARSA), *Be Careful What You Ask* (reward design), *Train Your Opponent* (self-play).

*Ask:* a video site rewards its recommender for minutes watched. What might it learn?

**Draw the Line.** *One Line*, *What a Mistake Costs*, *Two Models* (ROC and AUC), *A Different Crowd* (base rates), *Two Groups* (equal opportunity), *You Cannot Have It All* (promises that clash), *Real Loans* (5:1 costs, two age groups).

*Ask:* who should decide where the line goes: the data scientist?

### Real data

Level 7 of Ask Around and Branch Out use real measurements from the UCI **Breast Cancer Wisconsin (Diagnostic)** data set (Wolberg, Street and Mangasarian, 1995; CC BY 4.0): 569 biopsies, here a sample of 200 for Ask Around and 190 for Branch Out, two of the 30 measurements each, in `assets/js/real-data.js`. 

The other real levels:

| Game | Data | Licence |
|---|---|---|
| Roll Downhill 7 | 392 cars, 1970 to 1982, UCI Auto MPG | CC BY 4.0 |
| Find the Flock 7 | 342 penguins, palmerpenguins | CC0 |
| Slide the Window 7 | 240 digits, UCI Optical Recognition of Handwritten Digits | CC BY 4.0 |
| Pay Attention 7 | attention of GPT-2 small, computed offline from the published weights | modified MIT |
| Draw the Line 7 | 1,000 loans, UCI Statlog German Credit; the scores come from a logistic regression trained for this game, which never saw age, sex, marital status or the foreign-worker column | CC BY 4.0 |

Everything else is simulated, and every level says which it is.

Two numbers in the end-of-game card were checked for this game, not taken from a paper: k-nearest neighbours with k = 5 on all 30 standardised measurements of all 569 patients gets 97.0% right (leave-one-out) and finds 93.4% of the malignant cases. The other real figures and historical claims, in all ten games, are public facts quoted from memory of the sources; check them against the originals before using them in a paper.

## The Call It deck

The 104 picture cards come from the printed deck's PDF (`card-printer-export.pdf`, 187 MB, not in this repository): 128 fronts, of which 104 are picture cards and 24 are response cards. Only the pictures are used here, resized to at most 880 px and saved as WebP (5.8 MB in total).

- Each card's label was **verified by eye**. 25 of 26 themes follow the order TP, TN, FP, FN; the *Cleaning mop* theme (cards 93 to 96) is ordered FP, FN, TP, TN, and the data reflects that. `games/confusion/deck.js` holds id, theme, prediction, truth, label and a caption for every card. The split is exactly 26 of each outcome.
- The two code-snippet decks (*Bug*) print a mirrored copy of the code for table readability; the digital cards keep only the upright copy.
- The response card colours are sampled from the print: green means the model was right, red means it was wrong; strong means really positive, pale means really negative.

## Project layout

```
index.html            the home page (live viewer, progress, progress codes, class-link builder)
teach.html            the instructor page (paths, lesson cards, worksheets, progress-code reader)
serve.py              optional local server with caching off
.github/workflows/    pages.yml publishes the site from main; test.yml runs the tests on every push
assets/css/           tokens.css (the palette), base.css, game.css (layout of games 05 to 10), hub.css, teach.css
assets/js/            core.js (rng, sound, dialogs, expression parser, briefing player), shell.js (levels, results and wiring of
                      games 05 to 10), catalog.js (the list of games), lessons.js (lesson cards and worksheets),
                      progress-code.js, cases.js (end-of-game cards), real-data.js, hub.js, teach.js, icons.js, pai-fx.js
assets/cards/         the 104 picture cards (WebP)
assets/fonts/ vendor/ Bricolage Grotesque, JetBrains Mono, KaTeX 0.16, all self-hosted
assets/brand/         the Practical AI marks, one icon per game, partner logos
games/backprop/  confusion/  knn/  branch/                       games 01 to 04
games/descent/  flock/  window/  attend/  reward/  line/         games 05 to 10, all built the same way: docs/GAME_CONTRACT.md
tests/                unit/ (Node only), e2e/ (Chromium), lib/
tools/                layout_audit.js, check_knn_levels.js, make_brand.py, build_hosted.py (legacy, first four games only)
licenses/             third-party licence texts
```

## Extending it

- **A new game:** follow `docs/GAME_CONTRACT.md`, add a line to `assets/js/catalog.js` and a lesson to `assets/js/lessons.js`, and load its `scene.js` in `index.html`. The tests check that nothing is missing.
- **Trace the Net:** add an object to `games/backprop/levels.js` (inputs, layers with `W` and `b`, activation, target, learning rate, decimals, and a `scaffold`) and its real-case line to `REAL` in `game.js`. Check the maths with a finite-difference gradient check.
- **Ask Around:** add an object to `games/knn/levels.js`: a seeded `gen(rng)` returning `train` and `test` (and `mystery` for a by-hand level), a `mode` (`calls`, `tune` or `keep`), the `levers`, a `goal`, and a `case` (`title`, `names` for the two classes, `plural`, `noun`, `story`, `real`, `simulated`). `node tools/check_knn_levels.js` checks that the starting settings fail each goal and the settings the hint finds pass it. Try other seeds too, not one lucky draw.
- **Branch Out:** add a generator to `games/branch/levels.js` with a `case` that also names the two axes (`axes.x` and `axes.y`: `name`, `short`, `lo`, `hi`, `dec`). The plane is always -3 to 3 inside; `lo` and `hi` only change what the player sees. Calibrate the goal against `TR.greedy(train, leaves)`.
- **Briefings:** each game's `briefing.js` is a list of pages: a kicker, a title, a short body, formulas written as TeX and an optional figure. Keep a formula short enough to fit a phone.
- **Call It:** add pictures and entries to `deck.js`, and keep four labels per theme.
- **Logos:** `py -3 tools/make_brand.py` rewrites the SVGs (needs fontTools and Arial Bold). The PNGs were exported from them with Edge.

## Checks

The games need no install. The tests need Node 22 and Playwright:

```
npm install && npx playwright install chromium
npm run test:unit      # engines, level calibration, worksheets, codes
npm run test:e2e       # every level of every game in a real browser
npm test               # both
```

Unit tests check the maths against independent calculations and prove that every level of games 05 to 10 starts unsolved, can be solved, and is not won by guessing. Browser tests play the games, watch for errors, and run `tools/layout_audit.js` at six window sizes from 1920×1080 down to a phone on its side.

## Known limits

- The games have not been played by students. Goals were tuned by simulation, and one may need a nudge after a first class.
- Not tried with a screen reader.
- Sound is synthesized with the Web Audio API and has not been listened to on real speakers.
- Touch behaviour was checked at phone width in a desktop emulator, not on physical devices. The network animation (every step of every Trace the Net level, no errors) and *Solve for me* (one whole level) were driven by script and not watched on a real device.

## Credits and licences

- Fonts: Bricolage Grotesque and JetBrains Mono (SIL OFL 1.1).
- Formulas: KaTeX (MIT). Icons: Lucide (ISC). Shader ground: taste-skill effects by Leonxlnx (MIT).
- Real data: UCI Breast Cancer Wisconsin (Diagnostic), Auto MPG, Optical Recognition of Handwritten Digits and Statlog German Credit (CC BY 4.0); palmerpenguins (CC0); GPT-2 small weights (OpenAI, modified MIT).
- Card pictures: from the course's printed deck.
- TU Delft and Nationaal Kennisinstituut Onderwijs logos: taken from the project's slide template as the funder acknowledgement; they remain the property of their owners.

Licence texts are in `licenses/`.
