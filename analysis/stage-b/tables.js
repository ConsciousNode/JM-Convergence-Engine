'use strict';

const fs = require('fs');
const path = require('path');

function fmt(val, digits = 4) {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  return val.toFixed(digits);
}

function fmtPct(val, digits = 1) {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  return `${(val * 100).toFixed(digits)}%`;
}

function fmtCi(ci, digits = 4) {
  if (!Array.isArray(ci) || ci.length !== 2) return 'N/A';
  return `[${fmt(ci[0], digits)}, ${fmt(ci[1], digits)}]`;
}

function escPipe(str) {
  return String(str === null || str === undefined ? '' : str).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function loadResultsJsonl(resultsPath) {
  const lines = fs
    .readFileSync(resultsPath, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const byType = {};
  let codeSha256 = {};
  let inputSha256 = {};
  for (const line of lines) {
    const obj = JSON.parse(line);
    byType[obj.type] = obj.data;
    if (obj.code_sha256) codeSha256 = obj.code_sha256;
    if (obj.input_sha256) inputSha256 = obj.input_sha256;
  }
  return { byType, codeSha256, inputSha256 };
}

function generateReport(opts = {}) {
  const resultsPath = opts.resultsPath || path.join(__dirname, 'results.jsonl');
  const reportPath = opts.reportPath || path.join(__dirname, 'REPORT.md');
  const testResultsPath = opts.testResultsPath || path.join(__dirname, 'test-results.json');

  const { byType, codeSha256, inputSha256 } = loadResultsJsonl(resultsPath);
  const agreement = byType.agreement;
  const alcohol = byType.alcohol_labels;
  const pos = byType.control_positive;
  const neg = byType.control_negative;
  const shuf = byType.control_shuffle;
  const gate = byType.controls_gate;
  const modelsReal = byType.models_real;
  const t1 = byType.t1_real;
  const t2 = byType.t2_real;
  const t3 = byType.t3_real;
  const t4 = byType.t4_real;
  const t5 = byType.t5_real;

  let testSummary = null;
  if (fs.existsSync(testResultsPath)) {
    testSummary = JSON.parse(fs.readFileSync(testResultsPath, 'utf8'));
  }

  const lines = [];
  lines.push('# Stage B Model Fitting Report');
  lines.push('');
  lines.push('Every factual statement below is labeled **Measured:** (generated programmatically from `results.jsonl` by `tables.js`) or **Hypothesis:**. No table or number was typed by hand.');
  lines.push('');

  // Control failure gate banner if any control failed
  if (!gate.all_controls_passed) {
    lines.push('## Control Gate Failure');
    lines.push('');
    lines.push(
      `**Measured:** One or more controls failed (positive=${gate.positive_passed}, negative=${gate.negative_passed}, shuffle=${gate.shuffle_passed}). Per the preregistered rule, no support verdicts are reported on the real data.`
    );
    lines.push('');
  }

  // 1. What was built
  lines.push('## 1. What Was Built');
  lines.push('');
  lines.push('**Measured:** Zero-dependency Node.js analysis pipeline with SHA-256 provenance recorded in `results.jsonl`:');
  lines.push('');
  lines.push('| File | Role | SHA-256 |');
  lines.push('| :--- | :--- | :--- |');
  const roles = {
    'join.js': 'Validates SHA-256 and IDs, joins scores A & B to reactions, computes Stage A agreement',
    'alcohol.js': 'Assigns explicit name-only alcoholic labels (yes/no/unknown) and writes alcohol-labels.json',
    'fit.js': 'Fits M0–M5 with hierarchical shrinkage, LOVO MAE, 2,000-resample bootstrap CIs, and T1–T5',
    'controls.js': 'Builds planted positive, planted negative, and shuffle controls and writes results.jsonl',
    'tables.js': 'Generates all tables and prose in REPORT.md directly from results.jsonl',
    'test.js': 'Exercises all 5 required verification tests'
  };
  for (const [fname, role] of Object.entries(roles)) {
    lines.push(`| \`${fname}\` | ${role} | \`${codeSha256[fname] || 'N/A'}\` |`);
  }
  lines.push('');
  lines.push('**Measured:** Input file SHA-256 hashes verified unchanged:');
  lines.push('');
  lines.push('| Input File | SHA-256 |');
  lines.push('| :--- | :--- |');
  for (const [fname, hash] of Object.entries(inputSha256)) {
    lines.push(`| \`${fname}\` | \`${hash}\` |`);
  }
  lines.push('');

  // 2. Agreement Statistics
  lines.push('## 2. Stage A Scoring Agreement Statistics');
  lines.push('');
  lines.push('**Measured:** Summary of blind scorings A and B joined to `reactions.json`:');
  lines.push('');
  lines.push('| Metric | Value |');
  lines.push('| :--- | ---: |');
  lines.push(`| Total reactions | ${agreement.n_total} |`);
  lines.push(`| Both numeric (A and B) | ${agreement.n_both_numeric} |`);
  lines.push(`| Both \`null\` (dropped) | ${agreement.n_both_null} |`);
  lines.push(`| \`null\` in one scoring only | ${agreement.n_null_one_only} (A only: ${agreement.n_null_A_only}, B only: ${agreement.n_null_B_only}) |`);
  lines.push(`| Combined scored reactions used in Stage B | ${agreement.n_scored_combined} |`);
  lines.push(`| Exact agreement (among both numeric) | ${agreement.exact_agreement_count} / ${agreement.n_both_numeric} (${fmtPct(agreement.exact_agreement_rate)}) |`);
  lines.push(`| Agreement within ±1 (among both numeric) | ${agreement.within_1_count} / ${agreement.n_both_numeric} (${fmtPct(agreement.within_1_rate)}) |`);
  lines.push(`| Weighted Cohen's κ (quadratic) | ${fmt(agreement.weighted_kappa_quadratic)} |`);
  lines.push(`| Weighted Cohen's κ (linear) | ${fmt(agreement.weighted_kappa_linear)} |`);
  lines.push(`| Reactions with |A − B| ≥ 3 | ${agreement.large_disagreements_ge_3.length} |`);
  lines.push('');

  if (agreement.large_disagreements_ge_3.length > 0) {
    lines.push('**Measured:** Reactions where scorings A and B differ by 3 or more:');
    lines.push('');
    lines.push('| Video | Item | Score A | Score B | |Diff| | Combined | Quote |');
    lines.push('| :--- | :--- | ---: | ---: | ---: | ---: | :--- |');
    for (const d of agreement.large_disagreements_ge_3) {
      lines.push(
        `| ${escPipe(d.video_title)} | ${escPipe(d.item)} | ${d.score_A} | ${d.score_B} | ${d.abs_diff} | ${fmt(d.combined_score, 1)} | ${escPipe(d.quote)} |`
      );
    }
    lines.push('');
  } else {
    lines.push('**Measured:** Zero reactions had |A − B| ≥ 3.');
    lines.push('');
  }

  // 3. Control Results
  lines.push('## 3. Control Results');
  lines.push('');
  lines.push(
    `**Measured:** Overall control gate status: **${gate.all_controls_passed ? 'PASSED' : 'FAILED'}** (noise SD matched to real M3 residual SD = ${fmt(pos.noise_sd_used)}).`
  );
  lines.push('');
  lines.push('| Control | Expected | T1 Verdict (b, p) | T2 Verdict | Parameter Recovery / Check | Status |');
  lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
  lines.push(
    `| Planted Positive (M3: c=${pos.c_true}, k=${pos.k_true}) | Recover c & k in 95% CI; T2 Supported | ${pos.t1_verdict} (b=${fmt(pos.t1_b)}, p=${fmt(pos.t1_p)}) | ${pos.t2_verdict} | c=${fmt(pos.c_est)} ${fmtCi(pos.c_ci)} (${pos.c_recovered ? 'in CI' : 'miss'}); k=${fmt(pos.k_est)} ${fmtCi(pos.k_ci)} (${pos.k_recovered ? 'in CI' : 'miss'}) | ${pos.passed ? 'PASS' : 'FAIL'} |`
  );
  lines.push(
    `| Planted Negative (M1: item means only) | T1 not Supported; T2 not Supported | ${neg.t1_verdict} (b=${fmt(neg.t1_b)}, p=${fmt(neg.t1_p)}) | ${neg.t2_verdict} | T1 not supported=${neg.t1_failed_as_expected}; T2 not supported=${neg.t2_failed_as_expected} | ${neg.passed ? 'PASS' : 'FAIL'} |`
  );
  lines.push(
    `| Shuffle Control (within-video shuffled) | T1 not Supported; T2 not Supported | ${shuf.t1_verdict} (b=${fmt(shuf.t1_b)}, p=${fmt(shuf.t1_p)}) | ${shuf.t2_verdict} | T1 not supported=${shuf.t1_failed_as_expected}; T2 not supported=${shuf.t2_failed_as_expected} | ${shuf.passed ? 'PASS' : 'FAIL'} |`
  );
  lines.push('');

  lines.push('**Measured:** Control LOVO MAE comparison across M0–M5:');
  lines.push('');
  lines.push('| Control | M0 MAE | M1 MAE | M2 MAE | M3 MAE | M4 MAE | M5 MAE |');
  lines.push('| :--- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const [label, obj] of [
    ['Planted Positive', pos],
    ['Planted Negative', neg],
    ['Shuffle Control', shuf]
  ]) {
    const m = obj.lovo_mae;
    lines.push(
      `| ${label} | ${fmt(m.M0)} | ${fmt(m.M1)} | ${fmt(m.M2)} | ${fmt(m.M3)} | ${fmt(m.M4)} | ${fmt(m.M5)} |`
    );
  }
  lines.push('');

  // 4. M0-M5 Table (Real Data)
  lines.push('## 4. Model Comparison (M0–M5 on Real Data)');
  lines.push('');
  lines.push(
    `**Measured:** Fitted on ${modelsReal.n_videos_total} videos with scored reactions (${modelsReal.n_reactions_total} scored reactions total); leave-one-video-out evaluated on ${modelsReal.n_videos_lovo} videos with ≥ 3 scored reactions (${modelsReal.n_reactions_lovo} reactions).`
  );
  lines.push('');
  lines.push('| Model | Specification | LOVO MAE | Key Pooled Parameters (95% CI) | In-Sample SSE |');
  lines.push('| :--- | :--- | ---: | :--- | ---: |');
  const m = modelsReal.models;
  lines.push(`| M0 | Constant: s = a_video | ${fmt(m.M0.lovo_mae)} | μ_a = ${fmt(m.M0.mu_a)} | ${fmt(m.M0.sse, 2)} |`);
  lines.push(`| M1 | Item only: s = item mean | ${fmt(m.M1.lovo_mae)} | μ_item = ${fmt(m.M1.mu_item)} | ${fmt(m.M1.sse, 2)} |`);
  lines.push(`| M2 | Linear in n: s = a_video + b·n | ${fmt(m.M2.lovo_mae)} | μ_a = ${fmt(m.M2.mu_a)}, b = ${fmt(m.M2.b)} ${fmtCi(m.M2.b_ci)} | ${fmt(m.M2.sse, 2)} |`);
  lines.push(`| M3 | Saturating: s = c − (c − a_video)·e^(−k·n) | ${fmt(m.M3.lovo_mae)} | μ_a = ${fmt(m.M3.mu_a)}, c = ${fmt(m.M3.c)} ${fmtCi(m.M3.c_ci)}, k = ${fmt(m.M3.k)} ${fmtCi(m.M3.k_ci)} | ${fmt(m.M3.sse, 2)} |`);
  lines.push(`| M4 | Saturating + alcohol: k·(1 + g·alc_so_far) | ${fmt(m.M4.lovo_mae)} | c = ${fmt(m.M4.c)}, k = ${fmt(m.M4.k)}, g = ${fmt(m.M4.g)} ${fmtCi(m.M4.g_ci)} | ${fmt(m.M4.sse, 2)} |`);
  lines.push(`| M5 | Palate: M2 + d·palate_cleanser_before | ${fmt(m.M5.lovo_mae)} | b = ${fmt(m.M5.b)}, d = ${fmt(m.M5.d)} ${fmtCi(m.M5.d_ci)} | ${fmt(m.M5.sse, 2)} |`);
  lines.push('');

  lines.push('**Measured:** Pairwise LOVO MAE differences (negative favors the first model; 2,000 video-bootstrap resamples, seed 20261129):');
  lines.push('');
  lines.push('| Comparison | Difference (MAE) | 95% Bootstrap CI |');
  lines.push('| :--- | ---: | ---: |');
  for (const [pair, stat] of Object.entries(modelsReal.lovo_diffs)) {
    lines.push(`| ${pair} | ${fmt(stat.diff)} | ${fmtCi([stat.ci_low, stat.ci_high])} |`);
  }
  lines.push('');

  // 5. Preregistered Tests T1-T5
  lines.push('## 5. Preregistered Tests (T1–T5)');
  lines.push('');
  const verdictOrWithheld = (v) => (gate.all_controls_passed ? v : 'Withheld (control gate failed)');

  lines.push('| Test | Measured Statistics | Verdict | Preregistered Rule |');
  lines.push('| :--- | :--- | :--- | :--- |');
  lines.push(
    `| T1 (Order effect) | b = ${fmt(t1.b_obs)}, one-sided permutation p = ${fmt(t1.p_value)} (${t1.ge_count}/${t1.n_permutations} ≥ b_obs, seed ${t1.seed}) | **${verdictOrWithheld(t1.verdict)}** | "${t1.rule}" |`
  );
  lines.push(
    `| T2 (Approach to a level) | M3 MAE=${fmt(m.M3.lovo_mae)} vs M0=${fmt(m.M0.lovo_mae)}, M1=${fmt(m.M1.lovo_mae)}, M2=${fmt(m.M2.lovo_mae)}; M3−M2=${fmt(t2.m3_minus_m2.diff)} ${fmtCi([t2.m3_minus_m2.ci_low, t2.m3_minus_m2.ci_high])}; k=${fmt(t2.k)} ${fmtCi(t2.k_ci)}; c=${fmt(t2.c)} ${fmtCi(t2.c_ci)} vs first-reaction mean=${fmt(t2.first_reaction_mean)} | **${verdictOrWithheld(t2.verdict)}** | "${t2.rule}" |`
  );
  lines.push(
    `| T3 (Alcohol factor) | M4−M3=${fmt(t3.m4_minus_m3.diff)} ${fmtCi([t3.m4_minus_m3.ci_low, t3.m4_minus_m3.ci_high])}; g=${fmt(t3.g)} ${fmtCi(t3.g_ci)}; no-alcohol videos M3 (n_videos=${t3.no_alcohol_m3.n_videos}, n_reactions=${t3.no_alcohol_m3.n_reactions}): k=${fmt(t3.no_alcohol_m3.k)} ${fmtCi(t3.no_alcohol_m3.k_ci)}, c=${fmt(t3.no_alcohol_m3.c)} ${fmtCi(t3.no_alcohol_m3.c_ci)} | **${verdictOrWithheld(t3.verdict)}** | "${t3.rule}" |`
  );
  lines.push(
    `| T4 (Repeated items) | ${t4.n_pairs} pairs: last > first in ${t4.n_pos}, last < first in ${t4.n_neg}, ties in ${t4.n_tie}; mean change = ${fmt(t4.mean_change)}; one-sided sign-test p = ${fmt(t4.sign_test_p)} | **${verdictOrWithheld(t4.verdict)}** | "${t4.rule}" |`
  );
  lines.push(
    `| T5 (Edge cases) | ${t5.last_scored_le_neg1.length} videos with last scored reaction ≤ −1; ${t5.m0_or_m1_beats_m3.length} LOVO videos where M0 or M1 beats M3 | **Reported in full below** | "reported whatever T1–T4 show: every video whose last scored reaction is <= -1, and every video where M0 or M1 beats M3." |`
  );
  lines.push('');

  // T4 pairs list
  lines.push('### T4 Repeated-Item Pairs (In Full)');
  lines.push('');
  lines.push(`**Measured:** All ${t4.n_pairs} within-video repeated items with ≥ 2 scored reactions:`);
  lines.push('');
  lines.push('| Video | Item | Occurrences | First n | Last n | First Score | Last Score | Change |');
  lines.push('| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const p of t4.pairs) {
    lines.push(
      `| ${escPipe(p.video_title)} | ${escPipe(p.item)} | ${p.n_occurrences} | ${p.first_n} | ${p.last_n} | ${fmt(p.first_score, 1)} | ${fmt(p.last_score, 1)} | ${fmt(p.change, 1)} |`
    );
  }
  lines.push('');

  // 6. T5 Edge-case list in full
  lines.push('## 6. T5 Edge-Case List (In Full)');
  lines.push('');
  lines.push(`### 6a. Videos Whose Last Scored Reaction Is ≤ −1 (${t5.last_scored_le_neg1.length} videos)`);
  lines.push('');
  lines.push('**Measured:**');
  lines.push('');
  lines.push('| Video | Scored Reactions | Last Item | Last n | Last Score | Quote |');
  lines.push('| :--- | ---: | :--- | ---: | ---: | :--- |');
  for (const e of t5.last_scored_le_neg1) {
    lines.push(
      `| ${escPipe(e.video_title)} | ${e.scored_reactions} | ${escPipe(e.last_item)} | ${e.last_n} | ${fmt(e.last_score, 1)} | ${escPipe(e.last_quote)} |`
    );
  }
  lines.push('');

  lines.push(`### 6b. LOVO Videos Where M0 or M1 Beats M3 (${t5.m0_or_m1_beats_m3.length} videos)`);
  lines.push('');
  lines.push('**Measured:**');
  lines.push('');
  lines.push('| Video | Scored Reactions | M0 MAE | M1 MAE | M3 MAE | M0 < M3 | M1 < M3 |');
  lines.push('| :--- | ---: | ---: | ---: | ---: | :---: | :---: |');
  for (const e of t5.m0_or_m1_beats_m3) {
    lines.push(
      `| ${escPipe(e.video_title)} | ${e.n_reactions} | ${fmt(e.mae_M0)} | ${fmt(e.mae_M1)} | ${fmt(e.mae_M3)} | ${e.m0_beats_m3 ? 'Yes' : 'No'} | ${e.m1_beats_m3 ? 'Yes' : 'No'} |`
    );
  }
  lines.push('');

  // 7. Tests Summary
  if (testSummary) {
    lines.push('## 7. Verification Tests');
    lines.push('');
    lines.push(`**Measured:** ${testSummary.passed_count} / ${testSummary.total_count} tests passed.`);
    lines.push('');
    lines.push('| Test | Status | Details |');
    lines.push('| :--- | :--- | :--- |');
    for (const t of testSummary.tests) {
      lines.push(`| ${escPipe(t.name)} | ${t.passed ? 'PASS' : 'FAIL'} | ${escPipe(t.details)} |`);
    }
    lines.push('');
  }

  // 8. Full Alcohol-Label List
  lines.push('## 8. Full Alcohol-Label List (Name-Only Rules)');
  lines.push('');
  lines.push(
    `**Measured:** ${alcohol.total_distinct_items} distinct items labeled from item name alone: yes=${alcohol.counts.yes}, no=${alcohol.counts.no}, unknown=${alcohol.counts.unknown}.`
  );
  lines.push('');
  lines.push('| # | Item | Alcoholic | Matched Rule |');
  lines.push('| ---: | :--- | :--- | :--- |');
  alcohol.items.forEach((it, idx) => {
    lines.push(`| ${idx + 1} | ${escPipe(it.item)} | ${it.alcoholic} | \`${escPipe(it.matched_rule)}\` |`);
  });
  lines.push('');

  fs.writeFileSync(reportPath, lines.join('\n'), 'utf8');
  return reportPath;
}

if (require.main === module) {
  const outPath = generateReport();
  console.log(`Generated ${outPath}`);
}

module.exports = { generateReport };
