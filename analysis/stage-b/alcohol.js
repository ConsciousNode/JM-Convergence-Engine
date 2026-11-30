'use strict';

const fs = require('fs');
const path = require('path');
const { resolveInputPaths } = require('./join');

/**
 * Explicit name-only alcohol classification rules.
 * Evaluated strictly in order against the item name string alone (case-insensitive).
 *
 * 1. EXPLICIT_NON_ALCOHOLIC_OVERRIDES: items whose names contain an alcohol word
 *    (e.g., "beer") but explicitly denote a non-alcoholic product ("Non-Alcoholic",
 *    "Alcohol-Free", "Root Beer").
 * 2. ALCOHOLIC_RULES: explicit alcoholic beverage types, spirits, wines, cocktails,
 *    or known alcoholic RTD/spirit brand terms appearing in the item name.
 * 3. NON_ALCOHOLIC_RULES: explicit non-alcoholic food, snack, sandwich, condiment,
 *    soft drink, squash/cordial, energy drink, or meal-replacement terms in the name.
 * 4. Fallback: "unknown" when the item name alone does not identify alcoholic status.
 */
const EXPLICIT_NON_ALCOHOLIC_OVERRIDES = [
  { rule: 'override:non_alcoholic_label', pattern: /\b(non-alcoholic|alcohol-free|0\.0%)\b/i },
  { rule: 'override:root_beer', pattern: /\broot\s+beer\b/i }
];

const ALCOHOLIC_RULES = [
  {
    rule: 'alcohol:spirits_and_wine',
    pattern: /(?:\b(gin|vodka|whiskey|whisky|tequila|mezcal|wine|brennivin|rum|bourbon|scotch|brandy|liqueur|champagne|prosecco|cider|lager|stout|ipa)\b|\bg\.i\.n\.)/i
  },
  { rule: 'alcohol:cocktails_and_rtd', pattern: /\b(martini|g&t|buzzballz|booze|colada|'rita)\b/i }
];

const NON_ALCOHOLIC_RULES = [
  {
    rule: 'non_alcohol:food_and_snacks',
    pattern: /\b(sandwich|sandwiches|crisp|crisps|chips|biscuit|doughnuts?|donuts?|cheese|chutney|pickle|sausage|brisket|rib|potato|salad|wing|banana|tomato|pepper|beans|toast|spam|penis|starter|snack|snacks|paste|pastes|walkers|pringles|doritos|quavers|skips|bugles|frazzles|hula\s+hoops|monster\s+munch|nik\s+naks|pom-bear|mccoy's|space\s+raiders|cheddar|red\s+leicester|haggis|marmite|bacon|egg)\b/i
  },
  {
    rule: 'non_alcohol:soft_and_energy_drinks',
    pattern: /\b(squash|cordial|ribena|robinsons|energy|soda|fizzy|soft\s+drinks|lemonade|coffee|coke|dr\s+pepper|orangina|fanta|sprite|mountain\s+dew|gatorade|prime\s+hydration|olipop|huel|yfood|slimfast|power\s+shake|complete\s+nutrition|alani\s+nu|red\s+bull|vimto|celsius|bum\s+energy|bloom\s+sparkling)\b/i
  }
];

function classifyItemName(itemName) {
  const name = String(itemName || '').trim();
  for (const { rule, pattern } of EXPLICIT_NON_ALCOHOLIC_OVERRIDES) {
    if (pattern.test(name)) {
      return { item: name, alcoholic: 'no', matched_rule: rule };
    }
  }
  for (const { rule, pattern } of ALCOHOLIC_RULES) {
    if (pattern.test(name)) {
      return { item: name, alcoholic: 'yes', matched_rule: rule };
    }
  }
  for (const { rule, pattern } of NON_ALCOHOLIC_RULES) {
    if (pattern.test(name)) {
      return { item: name, alcoholic: 'no', matched_rule: rule };
    }
  }
  return { item: name, alcoholic: 'unknown', matched_rule: 'fallback:unknown' };
}

function labelAllItems(reactionsData) {
  const itemSet = new Set();
  for (const video of reactionsData.videos) {
    for (const r of video.reactions) {
      itemSet.add(r.item);
    }
  }
  const sortedItems = Array.from(itemSet).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const labels = sortedItems.map((name) => classifyItemName(name));
  const counts = { yes: 0, no: 0, unknown: 0 };
  for (const row of labels) counts[row.alcoholic] += 1;

  return {
    rule_order: [
      ...EXPLICIT_NON_ALCOHOLIC_OVERRIDES.map((r) => ({ label: 'no', rule: r.rule, pattern: r.pattern.toString() })),
      ...ALCOHOLIC_RULES.map((r) => ({ label: 'yes', rule: r.rule, pattern: r.pattern.toString() })),
      ...NON_ALCOHOLIC_RULES.map((r) => ({ label: 'no', rule: r.rule, pattern: r.pattern.toString() })),
      { label: 'unknown', rule: 'fallback:unknown', pattern: 'default' }
    ],
    total_distinct_items: labels.length,
    counts,
    items: labels
  };
}

function buildLabelMap(labelReport) {
  const map = new Map();
  for (const entry of labelReport.items) {
    map.set(entry.item, entry.alcoholic);
  }
  return map;
}

/**
 * Annotates joined videos with alcohol labels and cumulative alc_so_far.
 * alc_so_far counts alcoholic portions consumed so far in the video:
 * increments by 1 each time drinks_consumed_so_far advances (or on first appearance)
 * for an item labeled alcoholic === "yes".
 */
function annotateAlcohol(joinedVideos, labelMap) {
  return joinedVideos.map((v) => {
    let alcCount = 0;
    let lastAlcStep = null;
    let hasAlcohol = false;

    const reactions = v.reactions.map((r) => {
      const alc = labelMap.get(r.item) || classifyItemName(r.item).alcoholic;
      if (alc === 'yes') {
        hasAlcohol = true;
        if (lastAlcStep !== r.drinks_consumed_so_far) {
          alcCount += 1;
          lastAlcStep = r.drinks_consumed_so_far;
        }
      }
      return {
        ...r,
        alcoholic: alc,
        alc_so_far: alcCount
      };
    });

    return {
      ...v,
      has_alcohol: hasAlcohol,
      reactions
    };
  });
}

function generateAlcoholLabelsFile(opts = {}) {
  const paths = resolveInputPaths(opts);
  const outPath = opts.outPath || path.join(__dirname, 'alcohol-labels.json');
  const reactionsData = JSON.parse(fs.readFileSync(paths.reactions, 'utf8'));
  const report = labelAllItems(reactionsData);
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  return report;
}

if (require.main === module) {
  const report = generateAlcoholLabelsFile();
  console.log(JSON.stringify({ total_distinct_items: report.total_distinct_items, counts: report.counts }, null, 2));
}

module.exports = {
  classifyItemName,
  labelAllItems,
  buildLabelMap,
  annotateAlcohol,
  generateAlcoholLabelsFile
};
