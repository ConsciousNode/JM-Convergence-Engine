# Stage B Model Fitting Report

Every factual statement below is labeled **Measured:** (generated programmatically from `results.jsonl` by `tables.js`) or **Hypothesis:**. No table or number was typed by hand.

## 1. What Was Built

**Measured:** Zero-dependency Node.js analysis pipeline with SHA-256 provenance recorded in `results.jsonl`:

| File | Role | SHA-256 |
| :--- | :--- | :--- |
| `join.js` | Validates SHA-256 and IDs, joins scores A & B to reactions, computes Stage A agreement | `a68b5d4d39b700c8fafba41b3cce7d7b2dff97daf7d127d239e8154e491979c6` |
| `alcohol.js` | Assigns explicit name-only alcoholic labels (yes/no/unknown) and writes alcohol-labels.json | `d846e92ad1d1b4936f80de91f8b45d056127f6569d69a93ce03534f7ff6d2fc0` |
| `fit.js` | Fits M0–M5 with hierarchical shrinkage, LOVO MAE, 2,000-resample bootstrap CIs, and T1–T5 | `657c197610a9a391c46bd584cee8c073e2519ed3eb275d4c7ecf740f20f36889` |
| `controls.js` | Builds planted positive, planted negative, and shuffle controls and writes results.jsonl | `30be65e8b694c46a2cf497c19fa195a136d65dc0b0b9eca67b5da00b4cb028ba` |
| `tables.js` | Generates all tables and prose in REPORT.md directly from results.jsonl | `9bd65cd412348fa81b52b2747f5bdbf10fd410333527c5d47b52ad364ae4b0f7` |
| `test.js` | Exercises all 5 required verification tests | `7d166deb7905889b6bfb15d6c6db606ce1074dd21ad4f7a6339fa2da5e859ff4` |

**Measured:** Input file SHA-256 hashes verified unchanged:

| Input File | SHA-256 |
| :--- | :--- |
| `reactions.json` | `f2f171f28090d05688ef2c76e2354770a2a143a21f0e34cc004de5d08efdf635` |
| `scores-A.json` | `2eb4421c47a097fcb613e63696c4a63e2ba0f99f2a4191f59819bcb111464d96` |
| `scores-B.json` | `f7455b4ec8795424340e4dbaada8a39d0b4a2fc52d593775d8f62e03434f6ca3` |
| `key-A.json` | `d76607908b565b2a8019cf678da5601519973e725e732e9359f20443d0b564fd` |
| `key-B.json` | `bb9af36616d8e44d9e2c9181ecab555ecf04dc250a9b81bcb31d999413db499b` |
| `PREREGISTRATION-PHASE2.md` | `1409562db0546f931240291d64857e063fee078db0ad7e28bc1ca4f9d2a83700` |

## 2. Stage A Scoring Agreement Statistics

**Measured:** Summary of blind scorings A and B joined to `reactions.json`:

| Metric | Value |
| :--- | ---: |
| Total reactions | 302 |
| Both numeric (A and B) | 213 |
| Both `null` (dropped) | 85 |
| `null` in one scoring only | 4 (A only: 1, B only: 3) |
| Combined scored reactions used in Stage B | 217 |
| Exact agreement (among both numeric) | 197 / 213 (92.5%) |
| Agreement within ±1 (among both numeric) | 213 / 213 (100.0%) |
| Weighted Cohen's κ (quadratic) | 0.9878 |
| Weighted Cohen's κ (linear) | 0.9620 |
| Reactions with |A − B| ≥ 3 | 0 |

**Measured:** Zero reactions had |A − B| ≥ 3.

## 3. Control Results

**Measured:** Overall control gate status: **PASSED** (noise SD matched to real M3 residual SD = 1.3318).

| Control | Expected | T1 Verdict (b, p) | T2 Verdict | Parameter Recovery / Check | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Planted Positive (M3: c=2, k=0.5) | Recover c & k in 95% CI; T2 Supported | Supported (b=0.1164, p=0.0001) | Supported | c=2.0827 [1.7547, 3.0000] (in CI); k=0.3529 [0.1525, 0.5293] (in CI) | PASS |
| Planted Negative (M1: item means only) | T1 not Supported; T2 not Supported | Contradicted (b=-0.0209, p=0.7673) | Not supported | T1 not supported=true; T2 not supported=true | PASS |
| Shuffle Control (within-video shuffled) | T1 not Supported; T2 not Supported | Contradicted (b=-0.0231, p=0.7909) | Not supported | T1 not supported=true; T2 not supported=true | PASS |

**Measured:** Control LOVO MAE comparison across M0–M5:

| Control | M0 MAE | M1 MAE | M2 MAE | M3 MAE | M4 MAE | M5 MAE |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planted Positive | 1.3503 | 1.2729 | 1.4212 | 1.1359 | 1.1427 | 1.4341 |
| Planted Negative | 1.4158 | 1.4123 | 1.5223 | 1.4785 | 1.4782 | 1.5340 |
| Shuffle Control | 1.5361 | 1.5548 | 1.5385 | 1.5390 | 1.5390 | 1.5489 |

## 4. Model Comparison (M0–M5 on Real Data)

**Measured:** Fitted on 31 videos with scored reactions (217 scored reactions total); leave-one-video-out evaluated on 25 videos with ≥ 3 scored reactions (207 reactions).

| Model | Specification | LOVO MAE | Key Pooled Parameters (95% CI) | In-Sample SSE |
| :--- | :--- | ---: | :--- | ---: |
| M0 | Constant: s = a_video | 1.5361 | μ_a = 0.4301 | 388.55 |
| M1 | Item only: s = item mean | 1.5517 | μ_item = 0.3927 | 155.86 |
| M2 | Linear in n: s = a_video + b·n | 1.5271 | μ_a = 0.5298, b = -0.0259 [-0.1102, 0.0382] | 386.26 |
| M3 | Saturating: s = c − (c − a_video)·e^(−k·n) | 1.5271 | μ_a = 0.5312, c = -3.0000 [-3.0000, 3.0000], k = 0.0076 [0.0000, 0.0369] | 384.89 |
| M4 | Saturating + alcohol: k·(1 + g·alc_so_far) | 1.5390 | c = -3.0000, k = 0.0136, g = -0.6128 [-1.0000, 9.1000] | 382.09 |
| M5 | Palate: M2 + d·palate_cleanser_before | 1.5524 | b = -0.0244, d = 0.4746 [-0.7830, 1.3317] | 382.42 |

**Measured:** Pairwise LOVO MAE differences (negative favors the first model; 2,000 video-bootstrap resamples, seed 20261129):

| Comparison | Difference (MAE) | 95% Bootstrap CI |
| :--- | ---: | ---: |
| M3-M0 | -0.0090 | [-0.0254, 0.0096] |
| M3-M1 | -0.0246 | [-0.0436, -0.0013] |
| M3-M2 | 0.0000 | [-0.0031, 0.0027] |
| M4-M3 | 0.0119 | [-0.0147, 0.0333] |
| M5-M2 | 0.0253 | [-0.0035, 0.0622] |
| M2-M0 | -0.0090 | [-0.0279, 0.0120] |
| M1-M0 | 0.0157 | [-0.0016, 0.0407] |

## 5. Preregistered Tests (T1–T5)

| Test | Measured Statistics | Verdict | Preregistered Rule |
| :--- | :--- | :--- | :--- |
| T1 (Order effect) | b = -0.0259, one-sided permutation p = 0.8128 (8128/10000 ≥ b_obs, seed 20261129) | **Contradicted** | "Supported: b > 0 and permutation p < 0.05. Contradicted: b <= 0 with p > 0.5. Inconclusive: anything else." |
| T2 (Approach to a level) | M3 MAE=1.5271 vs M0=1.5361, M1=1.5517, M2=1.5271; M3−M2=0.0000 [-0.0031, 0.0027]; k=0.0076 [0.0000, 0.0369]; c=-3.0000 [-3.0000, 3.0000] vs first-reaction mean=0.6613 | **Not supported** | "Supported: M3 has lower LOVO error than M0, M1 and M2; CI on M3-M2 excludes 0; k 95% CI excludes 0; c 95% CI lies above pooled mean of each video first scored reaction. Not supported: any condition fails." |
| T3 (Alcohol factor) | M4−M3=0.0119 [-0.0147, 0.0333]; g=-0.6128 [-1.0000, 9.1000]; no-alcohol videos M3 (n_videos=21, n_reactions=113): k=0.0153 [0.0000, 0.0212], c=-3.0000 [-3.0000, -3.0000] | **Not supported** | "Supported: M4 beats M3 on LOVO error, with CI excluding 0, and g > 0." |
| T4 (Repeated items) | 47 pairs: last > first in 13, last < first in 21, ties in 13; mean change = -0.3085; one-sided sign-test p = 0.9393 | **Not supported** | "Supported: last > first in a majority of pairs, sign-test p < 0.05." |
| T5 (Edge cases) | 10 videos with last scored reaction ≤ −1; 8 LOVO videos where M0 or M1 beats M3 | **Reported in full below** | "reported whatever T1–T4 show: every video whose last scored reaction is <= -1, and every video where M0 or M1 beats M3." |

### T4 Repeated-Item Pairs (In Full)

**Measured:** All 47 within-video repeated items with ≥ 2 scored reactions:

| Video | Item | Occurrences | First n | Last n | First Score | Last Score | Change |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| We made James May drink every Buzzball | BuzzBallz Passion Fruit Martini | 4 | 1 | 7 | -1.0 | -2.0 | -1.0 |
| We made James May drink every Buzzball | BuzzBallz Berry Cherry Limeade | 3 | 2 | 2 | -2.0 | -1.5 | 0.5 |
| We made James May drink every Buzzball | BuzzBallz Lime 'Rita | 4 | 3 | 7 | 0.0 | 1.0 | 1.0 |
| We made James May drink every Buzzball | BuzzBallz Chili Mango | 5 | 4 | 7 | 1.0 | 0.0 | -1.0 |
| We made James May drink every Buzzball | BuzzBallz Choc Tease | 2 | 7 | 7 | 1.0 | 3.0 | 2.0 |
| James May savagely ranks UK crisps | Pringles Sour Cream & Onion | 2 | 5 | 5 | 1.0 | 2.0 | 1.0 |
| James May savagely ranks UK crisps | Skips Prawn Cocktail | 2 | 6 | 6 | -1.0 | -1.0 | 0.0 |
| James May savagely ranks UK crisps | Pom-Bear Original | 2 | 16 | 16 | 1.0 | 1.0 | 0.0 |
| James May savagely ranks UK crisps | Walkers Cheese & Onion | 2 | 22 | 22 | 2.0 | 3.0 | 1.0 |
| James May savagely ranks UK crisps | Hula Hoops Flavarings | 3 | 27 | 27 | -2.0 | -3.0 | -1.0 |
| Can James May make the best fish finger sandwich in the world? | Lucy's fish finger sandwich (air-fried breaded cod fish fingers, white bread, butter, tomato ketchup, salt and vinegar crisps) | 2 | 1 | 1 | 1.0 | 1.0 | 0.0 |
| James May tries American Spam & beans | American-style baked Spam and beans with Old Bay seasoning | 3 | 1 | 1 | 2.0 | 2.0 | 0.0 |
| James May rates his favourite British drinks | Robinsons Fruit & Barley Pink Grapefruit | 2 | 5 | 5 | 3.0 | 2.0 | -1.0 |
| James May rates his favourite British drinks | Zingy Lemon and Raspberry Squash | 2 | 11 | 11 | 2.0 | 2.0 | 0.0 |
| James May rates his favourite British drinks | Robinsons Mini Passion Fruit and Mango (diluted) | 2 | 15 | 16 | 1.0 | 2.0 | 1.0 |
| James May rates energy drinks | Red Bull The Iced Edition Sugarfree | 2 | 9 | 9 | -3.0 | -3.0 | 0.0 |
| James May rates energy drinks | Celsius Live Fit Fizz-Free Blue Razz Lemonade | 2 | 13 | 13 | 1.0 | 0.0 | -1.0 |
| James May rates food replacement drinks | yfood Happy Banana | 2 | 2 | 2 | -1.5 | 0.0 | 1.5 |
| James May rates food replacement drinks | EXALT Complete Nutrition Madagascan Vanilla | 2 | 5 | 5 | -1.5 | 0.0 | 1.5 |
| James May tries WEIRD American soft drinks | Fanta Chucky's Punch | 2 | 4 | 4 | -1.5 | -3.0 | -1.5 |
| James May tries WEIRD American soft drinks | Gatorade Thirst Quencher Midnight Ice | 4 | 8 | 8 | -1.0 | -3.0 | -2.0 |
| James May tries WEIRD American soft drinks | All 8 American soft drinks tested | 2 | 8 | 8 | -2.0 | -2.0 | 0.0 |
| James May tries the ultimate Texas BBQ | Franklin Barbecue beef rib | 2 | 2 | 5 | 2.0 | 1.5 | -0.5 |
| James May tries the ultimate Texas BBQ | Voodoo Doughnuts Raised Glazed | 2 | 12 | 12 | 2.0 | 1.0 | -1.0 |
| James May tries your cursed sandwiches | Marmite and banana sandwich | 3 | 3 | 3 | 1.0 | 0.0 | -1.0 |
| James May tries your cursed sandwiches | Haggis and steamed tender stem broccoli sandwich | 2 | 4 | 4 | 2.0 | 2.0 | 0.0 |
| James May rates celebrity drinks AGAIN | Betty Booze Sparkling Tequila with Oak Smoked Lemonade (Blake Lively) | 2 | 4 | 4 | 1.0 | 3.0 | 2.0 |
| James May tries putting curry in a sandwich | Marks & Spencer tinned Chicken Tikka Masala sandwich | 3 | 1 | 1 | 3.0 | 1.0 | -2.0 |
| James May rates celebrity drinks | James Gin London Drizzle with light tonic water, fruit, and cucumber | 2 | 1 | 6 | 2.5 | 3.0 | 0.5 |
| James May rates celebrity drinks | Papa Salt Coastal Gin (Margot Robbie) | 2 | 2 | 7 | 1.0 | -2.0 | -3.0 |
| James May rates celebrity drinks | Four Walls Whiskey (Rob McElhenney, Charlie Day & Glenn Howerton) | 2 | 6 | 7 | 2.0 | -1.0 | -3.0 |
| James May rates celebrity drinks | The Gardener Gin (Brad Pitt) | 2 | 7 | 7 | -1.0 | -2.0 | -1.0 |
| James May rates celebrity gins | Renais Gin (Emma Watson) | 2 | 2 | 2 | 1.0 | 1.0 | 0.0 |
| James May rates celebrity gins | Ramsay's Gin (Gordon Ramsay) | 2 | 3 | 3 | -1.0 | -1.0 | 0.0 |
| James May rates celebrity gins | Oath Gin (Valtteri Bottas) | 2 | 4 | 4 | 1.0 | 1.0 | 0.0 |
| James May rates celebrity gins | Great Bustard Gin (Downton Distillery) | 2 | 5 | 5 | 1.0 | 2.0 | 1.0 |
| James May drinks some of his favourite cocktails in his bunker | James Gin American Mustard Vesper Martini | 2 | 4 | 4 | 2.0 | 2.0 | 0.0 |
| James May drinks some of his favourite cocktails in his bunker | James Gin American Mustard Dry Martini (thyme liqueur rinse) | 2 | 5 | 5 | 2.0 | 3.0 | 1.0 |
| James May cheese pt.2 - The ultimate showdown | Fried Monterey Jack cheese sandwich | 3 | 2 | 2 | 1.0 | -1.0 | -2.0 |
| James May cheese pt.2 - The ultimate showdown | Fried British mature cheddar cheese sandwich | 2 | 3 | 3 | -1.0 | -3.0 | -2.0 |
| James May tries ALL major fizzy drinks at once | Mixture of all major fizzy drinks + out-of-date instant coffee | 2 | 2 | 2 | 1.0 | 2.0 | 1.0 |
| James May tries ALL major fizzy drinks at once | Dr Pepper + out-of-date instant coffee | 3 | 3 | 3 | 1.0 | 0.0 | -1.0 |
| James May tries Monster Munch for the first time | Monster Munch sandwich (Pickled Onion & Roast Beef on white bread) | 2 | 1 | 1 | -1.0 | -3.0 | -2.0 |
| James May tries a bacon, banana & peanut butter sandwich | Bacon, banana, and peanut butter sandwich | 2 | 1 | 1 | 0.0 | -1.0 | -1.0 |
| James May tries your sandwich suggestions | Nick Dutch's sandwich (dairy-free cheese, gluten-free bread with Lurpak spreadable butter, raw spinach, steamed orange bell pepper, tomato slices, Cajun seasoning) | 2 | 3 | 3 | 1.0 | 1.0 | 0.0 |
| James May tries Rachael's homemade pickle | Rachael's homemade Bim's Chutney on cheddar | 2 | 2 | 2 | 3.0 | 2.0 | -1.0 |
| James May compares the ultimate egg sandwiches | Boiled egg and salad cream sandwich | 2 | 2 | 3 | 1.5 | 1.0 | -0.5 |

## 6. T5 Edge-Case List (In Full)

### 6a. Videos Whose Last Scored Reaction Is ≤ −1 (10 videos)

**Measured:**

| Video | Scored Reactions | Last Item | Last n | Last Score | Quote |
| :--- | ---: | :--- | ---: | ---: | :--- |
| James May savagely ranks UK crisps | 33 | Hula Hoops Flavarings | 27 | -3.0 | disgusting |
| James May tries WEIRD American soft drinks | 13 | All 8 American soft drinks tested | 8 | -2.0 | horrid horrid horrid horrid horrid horrid horrid horrid. |
| James May rates celebrity drinks AGAIN | 6 | Diddly Squat Farm Shop Gin in a Tin (Jeremy Clarkson) | 6 | -2.5 | we can edit around being sick can't we |
| James May rates celebrity drinks | 11 | Four Walls Whiskey (Rob McElhenney, Charlie Day & Glenn Howerton) | 7 | -1.0 | this on the other hand now I've gone off it I'll have Ricky ja's vodka |
| James May tries ALL major fizzy drinks at once | 7 | Coke + Dr Pepper + Orangina + out-of-date instant coffee | 4 | -1.0 | it's a completely different drink that's not very good is it |
| James May tries Monster Munch for the first time | 2 | Monster Munch sandwich (Pickled Onion & Roast Beef on white bread) | 1 | -3.0 | that should not be inflicted on anybody in the world |
| James May tries a bacon, banana & peanut butter sandwich | 2 | Bacon, banana, and peanut butter sandwich | 1 | -1.0 | oh it's not horrid it's it's too much |
| James May tries Rachael's homemade pickle | 4 | Branston Pickle on cheddar | 3 | -1.0 | well i just thought that branston seems slightly thin afterwards |
| Jeremy Clarkson, Richard Hammond & James May Rate Foods From Around The World \| Snack Wars | 1 | Gin and tonic | 1 | -3.0 | that is a disgusting gy |
| 🤢 Vom-worthy Delicacies: Gordon Ramsay and James May's Wild Man-Off Taste Test \| The F Word | 3 | Icelandic hakarl (rotten shark) with Brennivin | 4 | -1.0 | bloody hell ah I don't I wouldn't actually recommend that |

### 6b. LOVO Videos Where M0 or M1 Beats M3 (8 videos)

**Measured:**

| Video | Scored Reactions | M0 MAE | M1 MAE | M3 MAE | M0 < M3 | M1 < M3 |
| :--- | ---: | ---: | ---: | ---: | :---: | :---: |
| We made James May drink every Buzzball | 19 | 1.1759 | 1.1696 | 1.2132 | Yes | Yes |
| James May rates his favourite British drinks | 19 | 1.7490 | 1.8824 | 1.7918 | Yes | No |
| James May rates food replacement drinks | 7 | 1.1905 | 1.1601 | 1.1876 | No | Yes |
| James May tries the ultimate Texas BBQ | 11 | 1.0617 | 1.0939 | 1.0803 | Yes | No |
| James May Rates Energy Drinks | 5 | 2.3075 | 2.2584 | 2.3314 | Yes | Yes |
| James May cheese pt.2 - The ultimate showdown | 7 | 1.7737 | 1.7514 | 1.8000 | Yes | Yes |
| James May tastes his new gin for the first time | 3 | 1.0309 | 1.0403 | 1.1105 | Yes | Yes |
| James May makes the most disgusting sandwiches yet | 3 | 0.8076 | 0.7959 | 0.8149 | Yes | Yes |

## 7. Verification Tests

**Measured:** 5 / 5 tests passed.

| Test | Status | Details |
| :--- | :--- | :--- |
| Test 1: join refuses missing id and altered source_sha256 | PASS | Missing-ID rejected ("Missing id "A99928" from scores-A (present in key-A)."); altered hash rejected ("SHA256 mismatch for key-A: expected f2f171f28090d05688ef2c76e2354770a2a143a21f0e34cc004de5d08efdf635, got 02f171f28090d05688ef2c76e2354770a2a143a21f0e34cc004de5d08efdf635") |
| Test 2: positive control recovers planted c and k inside 95% CIs | PASS | c=2.0827 CI=[1.7547, 3.0000] (true=2); k=0.3529 CI=[0.1525, 0.5293] (true=0.5); T2=Supported |
| Test 3: negative and shuffle controls fail T1 and T2 | PASS | Negative(T1=Contradicted, T2=Not supported); Shuffle(T1=Contradicted, T2=Not supported) |
| Test 4: determinism (byte-identical results.jsonl across two runs) | PASS | Byte-identical (54363 bytes across 2 independent runs) |
| Test 5: LOVO never sees held-out video while fitting | PASS | Verified strict isolation across all 25 LOVO folds |

## 8. Full Alcohol-Label List (Name-Only Rules)

**Measured:** 182 distinct items labeled from item name alone: yes=44, no=137, unknown=1.

| # | Item | Alcoholic | Matched Rule |
| ---: | :--- | :--- | :--- |
| 1 | A&W Root Beer | no | `override:root_beer` |
| 2 | Alani Nu Cosmic Stardust | no | `non_alcohol:soft_and_energy_drinks` |
| 3 | All 4 sandwich pastes (Beef, Chicken, Chicken & Ham, Crab) | no | `non_alcohol:food_and_snacks` |
| 4 | All 8 American soft drinks tested | no | `non_alcohol:soft_and_energy_drinks` |
| 5 | American-style baked Spam and beans with Old Bay seasoning | no | `non_alcohol:food_and_snacks` |
| 6 | Apple and Pear Squash | no | `non_alcohol:soft_and_energy_drinks` |
| 7 | BERO Non-Alcoholic Beer (Tom Holland) | no | `override:non_alcoholic_label` |
| 8 | BOL Blueberry Power Shake | no | `non_alcohol:soft_and_energy_drinks` |
| 9 | Bacon, banana, and peanut butter sandwich | no | `non_alcohol:food_and_snacks` |
| 10 | Benny energy drink (auto-caption name) | no | `non_alcohol:soft_and_energy_drinks` |
| 11 | Betty Booze Sparkling Tequila with Oak Smoked Lemonade (Blake Lively) | yes | `alcohol:spirits_and_wine` |
| 12 | Bloom Sparkling Energy | no | `non_alcohol:soft_and_energy_drinks` |
| 13 | Blue dot gin (sample 4) | yes | `alcohol:spirits_and_wine` |
| 14 | Blue dot gin (sample 4) and previous three gin samples | yes | `alcohol:spirits_and_wine` |
| 15 | Blue dot gin with tonic (Asian Parsnip Gin) | yes | `alcohol:spirits_and_wine` |
| 16 | Blue dot gin with tonic (vs. Red dot gin with tonic) | yes | `alcohol:spirits_and_wine` |
| 17 | Boiled egg and salad cream sandwich | no | `non_alcohol:food_and_snacks` |
| 18 | Boiled egg and salad cream sandwich vs. boiled egg and sandwich spread sandwich | no | `non_alcohol:food_and_snacks` |
| 19 | Boiled egg and sandwich spread sandwich | no | `non_alcohol:food_and_snacks` |
| 20 | Branston Pickle on cheddar | no | `non_alcohol:food_and_snacks` |
| 21 | Bugles Southern Style BBQ | no | `non_alcohol:food_and_snacks` |
| 22 | Bull's penis | no | `non_alcohol:food_and_snacks` |
| 23 | Bum Energy | no | `non_alcohol:soft_and_energy_drinks` |
| 24 | BuzzBallz Berry Cherry Limeade | yes | `alcohol:cocktails_and_rtd` |
| 25 | BuzzBallz Chili Mango | yes | `alcohol:cocktails_and_rtd` |
| 26 | BuzzBallz Choc Tease | yes | `alcohol:cocktails_and_rtd` |
| 27 | BuzzBallz Lime 'Rita | yes | `alcohol:cocktails_and_rtd` |
| 28 | BuzzBallz Lotta Colada | yes | `alcohol:cocktails_and_rtd` |
| 29 | BuzzBallz Passion Fruit Martini | yes | `alcohol:cocktails_and_rtd` |
| 30 | BuzzBallz Strawberry 'Rita | yes | `alcohol:cocktails_and_rtd` |
| 31 | C4 Performance Energy / Smart Energy | no | `non_alcohol:soft_and_energy_drinks` |
| 32 | Celsius Live Fit Fizz-Free Blue Razz Lemonade | no | `non_alcohol:soft_and_energy_drinks` |
| 33 | Cheddar cheese off-cut | no | `non_alcohol:food_and_snacks` |
| 34 | Coke + Dr Pepper + Orangina + out-of-date instant coffee | no | `non_alcohol:food_and_snacks` |
| 35 | Combined salt & vinegar crisp and chip shop chip sandwich | no | `non_alcohol:food_and_snacks` |
| 36 | Combined salt & vinegar crisp and chip shop chip sandwich with tomato ketchup | no | `non_alcohol:food_and_snacks` |
| 37 | Cygnet Welsh Dry Gin (Katherine Jenkins) | yes | `alcohol:spirits_and_wine` |
| 38 | Diddly Squat Farm Gin (Jeremy Clarkson) | yes | `alcohol:spirits_and_wine` |
| 39 | Diddly Squat Farm Shop Gin in a Tin (Jeremy Clarkson) | yes | `alcohol:spirits_and_wine` |
| 40 | Doritos Flamin' Hot | no | `non_alcohol:food_and_snacks` |
| 41 | Dos Hombres Mezcal (Aaron Paul & Bryan Cranston) | yes | `alcohol:spirits_and_wine` |
| 42 | Double dot gin (sample 5) | yes | `alcohol:spirits_and_wine` |
| 43 | Dr Pepper + out-of-date instant coffee | no | `non_alcohol:food_and_snacks` |
| 44 | Dutch Barn Vodka (Ricky Gervais) | yes | `alcohol:spirits_and_wine` |
| 45 | EXALT Complete Nutrition Madagascan Vanilla | no | `non_alcohol:soft_and_energy_drinks` |
| 46 | Elderflower Cordial | no | `non_alcohol:soft_and_energy_drinks` |
| 47 | Fanta Chucky's Punch | no | `non_alcohol:soft_and_energy_drinks` |
| 48 | Four Walls Whiskey (Rob McElhenney, Charlie Day & Glenn Howerton) | yes | `alcohol:spirits_and_wine` |
| 49 | Franklin Barbecue beef rib | no | `non_alcohol:food_and_snacks` |
| 50 | Franklin Barbecue brisket | no | `non_alcohol:food_and_snacks` |
| 51 | Franklin Barbecue jalapeno cheesy sausage | no | `non_alcohol:food_and_snacks` |
| 52 | Franklin Barbecue potato salad | no | `non_alcohol:food_and_snacks` |
| 53 | Franklin Barbecue regular sausage | no | `non_alcohol:food_and_snacks` |
| 54 | Frazzles Crispy Bacon | no | `non_alcohol:food_and_snacks` |
| 55 | Fried British mature cheddar cheese sandwich | no | `non_alcohol:food_and_snacks` |
| 56 | Fried Monterey Jack cheese sandwich | no | `non_alcohol:food_and_snacks` |
| 57 | Fried Monterey Jack cheese sandwich with American mustard | no | `non_alcohol:food_and_snacks` |
| 58 | Gary Barlow Organic White Wine | yes | `alcohol:spirits_and_wine` |
| 59 | Gatorade Thirst Quencher Midnight Ice | no | `non_alcohol:soft_and_energy_drinks` |
| 60 | Ghost Energy Welch's Grape | no | `non_alcohol:soft_and_energy_drinks` |
| 61 | Gin and tonic | yes | `alcohol:spirits_and_wine` |
| 62 | Gin and tonic (palate cleanser) | yes | `alcohol:spirits_and_wine` |
| 63 | Gorgie Protein Energy Drink | no | `non_alcohol:soft_and_energy_drinks` |
| 64 | Grated Red Leicester and Branston Pickle sandwich (compared with grated cheddar and Branston Pickle sandwich) | no | `non_alcohol:food_and_snacks` |
| 65 | Grated cheddar and Branston Pickle sandwich | no | `non_alcohol:food_and_snacks` |
| 66 | Great Bustard Gin (Downton Distillery) | yes | `alcohol:spirits_and_wine` |
| 67 | Haggis and steamed tender stem broccoli sandwich | no | `non_alcohol:food_and_snacks` |
| 68 | Honey & Dijon mustard baked beans on toast | no | `non_alcohol:food_and_snacks` |
| 69 | Huel Ready-to-Drink Chocolate | no | `non_alcohol:soft_and_energy_drinks` |
| 70 | Hula Hoops Beef | no | `non_alcohol:food_and_snacks` |
| 71 | Hula Hoops Flavarings | no | `non_alcohol:food_and_snacks` |
| 72 | Icelandic hakarl (rotten shark) with Brennivin | yes | `alcohol:spirits_and_wine` |
| 73 | James Gin American Mustard (neat) | yes | `alcohol:spirits_and_wine` |
| 74 | James Gin American Mustard Dry Martini (thyme liqueur rinse) | yes | `alcohol:spirits_and_wine` |
| 75 | James Gin American Mustard G&T (plain tonic) | yes | `alcohol:spirits_and_wine` |
| 76 | James Gin American Mustard G&T with lemon peel zest | yes | `alcohol:spirits_and_wine` |
| 77 | James Gin American Mustard Vesper Martini | yes | `alcohol:spirits_and_wine` |
| 78 | James Gin London Drizzle (palate cleanser) | yes | `alcohol:spirits_and_wine` |
| 79 | James Gin London Drizzle with light tonic water, fruit, and cucumber | yes | `alcohol:spirits_and_wine` |
| 80 | Japanese cherry-flavored snack (unidentified brand) | no | `non_alcohol:food_and_snacks` |
| 81 | Japanese marble-stopper soda (unidentified brand) | no | `non_alcohol:soft_and_energy_drinks` |
| 82 | Japanese seaweed root snack (unidentified brand) | no | `non_alcohol:food_and_snacks` |
| 83 | Juicy Peach and Raspberry Squash | no | `non_alcohol:soft_and_energy_drinks` |
| 84 | Kettle Chips Sea Salt & Balsamic Vinegar of Modena | no | `non_alcohol:food_and_snacks` |
| 85 | Laotian snake whiskey | yes | `alcohol:spirits_and_wine` |
| 86 | Lucy's fish finger sandwich (air-fried breaded cod fish fingers, white bread, butter, tomato ketchup, salt and vinegar crisps) | no | `non_alcohol:food_and_snacks` |
| 87 | Marks & Spencer tinned Chicken Tikka Masala sandwich | no | `non_alcohol:food_and_snacks` |
| 88 | Marmite and banana sandwich | no | `non_alcohol:food_and_snacks` |
| 89 | Marmite and banana sandwich; Haggis and steamed tender stem broccoli sandwich | no | `non_alcohol:food_and_snacks` |
| 90 | McCoy's Ridge Cut Cheddar & Onion | no | `non_alcohol:food_and_snacks` |
| 91 | McCoy's Ridge Cut Ready Salted | no | `non_alcohol:food_and_snacks` |
| 92 | McCoy's Ridge Cut Salt & Malt Vinegar | no | `non_alcohol:food_and_snacks` |
| 93 | Mixture of all major fizzy drinks | no | `non_alcohol:soft_and_energy_drinks` |
| 94 | Mixture of all major fizzy drinks + out-of-date instant coffee | no | `non_alcohol:soft_and_energy_drinks` |
| 95 | Mo's Hot Chicken Burning Love wing | no | `non_alcohol:food_and_snacks` |
| 96 | Mo's Hot Chicken Hot wing | no | `non_alcohol:food_and_snacks` |
| 97 | Mo's Hot Chicken Medium wing | no | `non_alcohol:food_and_snacks` |
| 98 | Mo's Hot Chicken Mild wing | no | `non_alcohol:food_and_snacks` |
| 99 | Monster Energy Ultra Vice Guava | no | `non_alcohol:soft_and_energy_drinks` |
| 100 | Monster Energy Ultra Zero Sugar | no | `non_alcohol:soft_and_energy_drinks` |
| 101 | Monster Munch Pickled Onion | no | `non_alcohol:food_and_snacks` |
| 102 | Monster Munch Roast Beef | no | `non_alcohol:food_and_snacks` |
| 103 | Monster Munch Sweet & Spicy | no | `non_alcohol:food_and_snacks` |
| 104 | Monster Munch sandwich (Pickled Onion & Roast Beef on white bread) | no | `non_alcohol:food_and_snacks` |
| 105 | Mountain Dew Baja Blast | no | `non_alcohol:soft_and_energy_drinks` |
| 106 | Nick Dutch's sandwich (dairy-free cheese, gluten-free bread with Lurpak spreadable butter, raw spinach, steamed orange bell pepper, tomato slices, Cajun seasoning) | no | `non_alcohol:food_and_snacks` |
| 107 | Nik Naks Nice 'N' Spicy | no | `non_alcohol:food_and_snacks` |
| 108 | Oath Gin (Valtteri Bottas) | yes | `alcohol:spirits_and_wine` |
| 109 | Olipop Banana Cream | no | `non_alcohol:food_and_snacks` |
| 110 | Orange and Pineapple Double Strength Squash | no | `non_alcohol:soft_and_energy_drinks` |
| 111 | Orange dot gin (sample 2) | yes | `alcohol:spirits_and_wine` |
| 112 | Papa Salt Coastal Gin (Margot Robbie) | yes | `alcohol:spirits_and_wine` |
| 113 | Plain banana | no | `non_alcohol:food_and_snacks` |
| 114 | Pom-Bear Original | no | `non_alcohol:food_and_snacks` |
| 115 | Prime Hydration Blue Raspberry | no | `non_alcohol:soft_and_energy_drinks` |
| 116 | Princes Chicken & Ham Paste sandwich | no | `non_alcohol:food_and_snacks` |
| 117 | Pringles Sour Cream & Onion | no | `non_alcohol:food_and_snacks` |
| 118 | Quavers Cheese | no | `non_alcohol:food_and_snacks` |
| 119 | Rachael's homemade Bim's Chutney on cheddar | no | `non_alcohol:food_and_snacks` |
| 120 | Rachael's homemade May's Chutney (ploughman's-style) on cheddar | no | `non_alcohol:food_and_snacks` |
| 121 | Ramsay's Gin (Gordon Ramsay) | yes | `alcohol:spirits_and_wine` |
| 122 | Raw Monterey Jack cheese | no | `non_alcohol:food_and_snacks` |
| 123 | Red Bull (original) | no | `non_alcohol:soft_and_energy_drinks` |
| 124 | Red Bull The Apricot Edition (Apricot-Strawberry) | no | `non_alcohol:soft_and_energy_drinks` |
| 125 | Red Bull The Iced Edition Sugarfree | no | `non_alcohol:soft_and_energy_drinks` |
| 126 | Red Leicester cheese off-cut | no | `non_alcohol:food_and_snacks` |
| 127 | Red dot gin (sample 1) | yes | `alcohol:spirits_and_wine` |
| 128 | Red dot gin and Blue dot gin (neat re-taste) | yes | `alcohol:spirits_and_wine` |
| 129 | Red dot gin, Blue dot gin, and Double dot gin | yes | `alcohol:spirits_and_wine` |
| 130 | Reign Storm Clean Energy Peach Nectarine | no | `non_alcohol:soft_and_energy_drinks` |
| 131 | Renais Gin (Emma Watson) | yes | `alcohol:spirits_and_wine` |
| 132 | Ribena Blackcurrant Squash | no | `non_alcohol:soft_and_energy_drinks` |
| 133 | Rich Blackberry and Blueberry Squash | no | `non_alcohol:soft_and_energy_drinks` |
| 134 | Rise/Ryse Protein Prebiotic Energy Drink | no | `non_alcohol:soft_and_energy_drinks` |
| 135 | Robinsons Blackcurrant Squash | no | `non_alcohol:soft_and_energy_drinks` |
| 136 | Robinsons Fruit & Barley Pink Grapefruit | no | `non_alcohol:soft_and_energy_drinks` |
| 137 | Robinsons Lemon Squash | no | `non_alcohol:soft_and_energy_drinks` |
| 138 | Robinsons Mini Passion Fruit and Mango (diluted) | no | `non_alcohol:soft_and_energy_drinks` |
| 139 | Robinsons Mini Passion Fruit and Mango (undiluted concentrate) | no | `non_alcohol:soft_and_energy_drinks` |
| 140 | Robinsons Orange Squash | no | `non_alcohol:soft_and_energy_drinks` |
| 141 | Robinsons Summer Fruits Squash | no | `non_alcohol:soft_and_energy_drinks` |
| 142 | Rose's Lime Juice Cordial | no | `non_alcohol:soft_and_energy_drinks` |
| 143 | Sainsbury's Beef Paste sandwich | no | `non_alcohol:food_and_snacks` |
| 144 | Sainsbury's Chicken Paste sandwich | no | `non_alcohol:food_and_snacks` |
| 145 | Salted potato stick snacks (initially mistaken for Pocky) | no | `non_alcohol:food_and_snacks` |
| 146 | Shippam's Classic Crab Paste sandwich | no | `non_alcohol:food_and_snacks` |
| 147 | Skips Prawn Cocktail | no | `non_alcohol:food_and_snacks` |
| 148 | SlimFast Ready-to-Drink Strawberry | no | `non_alcohol:soft_and_energy_drinks` |
| 149 | Space Raiders Beef Flavour | no | `non_alcohol:food_and_snacks` |
| 150 | Sprite Chill Cherry Lime | no | `non_alcohol:soft_and_energy_drinks` |
| 151 | Starbucks Tripleshot Energy | no | `non_alcohol:soft_and_energy_drinks` |
| 152 | Steamed orange bell pepper | no | `non_alcohol:food_and_snacks` |
| 153 | Still G.I.N. (Snoop Dogg & Dr. Dre) | yes | `alcohol:spirits_and_wine` |
| 154 | Strawberry Ribena | no | `non_alcohol:soft_and_energy_drinks` |
| 155 | Strawberry panda biscuit (unidentified brand) | no | `non_alcohol:food_and_snacks` |
| 156 | Teremana Tequila (Dwayne Johnson) | yes | `alcohol:spirits_and_wine` |
| 157 | The F Word restaurant starter (bacon, poached egg, bubble and squeak without potato) | no | `non_alcohol:food_and_snacks` |
| 158 | The Gardener Gin (Brad Pitt) | yes | `alcohol:spirits_and_wine` |
| 159 | Tomato slice | no | `non_alcohol:food_and_snacks` |
| 160 | Unidentified individually wrapped Japanese snack | no | `non_alcohol:food_and_snacks` |
| 161 | Unwell Energy (passion fruit) | no | `non_alcohol:soft_and_energy_drinks` |
| 162 | Unwell Kiwi Pineapple | unknown | `fallback:unknown` |
| 163 | Vimto Energy | no | `non_alcohol:soft_and_energy_drinks` |
| 164 | Voodoo Doughnuts Bacon Maple Bar | no | `non_alcohol:food_and_snacks` |
| 165 | Voodoo Doughnuts Raised Glazed | no | `non_alcohol:food_and_snacks` |
| 166 | Voodoo Doughnuts Voodoo Doll (called 'old dirty bastard' by James) | no | `non_alcohol:food_and_snacks` |
| 167 | Voodoo Doughnuts bubblegum doughnut | no | `non_alcohol:food_and_snacks` |
| 168 | Voodoo Doughnuts chocolate and peanut butter doughnut | no | `non_alcohol:food_and_snacks` |
| 169 | Voodoo Doughnuts pink frosted sprinkle doughnut | no | `non_alcohol:food_and_snacks` |
| 170 | Voodoo Doughnuts pumpkin-filled doughnut | no | `non_alcohol:food_and_snacks` |
| 171 | Walkers Baked Wotsits Really Cheesy | no | `non_alcohol:food_and_snacks` |
| 172 | Walkers Cheese & Onion | no | `non_alcohol:food_and_snacks` |
| 173 | Walkers French Fries Ready Salted | no | `non_alcohol:food_and_snacks` |
| 174 | Walkers MAX Punchy Paprika | no | `non_alcohol:food_and_snacks` |
| 175 | Walkers Ready Salted | no | `non_alcohol:food_and_snacks` |
| 176 | Walkers Salt & Vinegar | no | `non_alcohol:food_and_snacks` |
| 177 | Walkers Sensations Thai Sweet Chilli | no | `non_alcohol:food_and_snacks` |
| 178 | Walkers Squares Salt & Vinegar | no | `non_alcohol:food_and_snacks` |
| 179 | Walkers salt & vinegar crisp sandwich | no | `non_alcohol:food_and_snacks` |
| 180 | Yellow dot gin (sample 3) | yes | `alcohol:spirits_and_wine` |
| 181 | Zingy Lemon and Raspberry Squash | no | `non_alcohol:soft_and_energy_drinks` |
| 182 | yfood Happy Banana | no | `non_alcohol:food_and_snacks` |
