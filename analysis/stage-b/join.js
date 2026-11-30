'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_DATA_DIR = fs.existsSync(path.join(__dirname, 'data', 'reactions.json'))
  ? path.join(__dirname, 'data')
  : '/working_dir/c_1b9344a185a1b8cc/user_uploaded_files/ttl=63d/user_uploaded';

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function resolveInputPaths(opts = {}) {
  const dataDir = opts.dataDir || process.env.STAGE_B_DATA_DIR || DEFAULT_DATA_DIR;
  const pick = (explicit, candidates) => {
    if (explicit) return explicit;
    for (const rel of candidates) {
      const p = path.isAbsolute(rel) ? rel : path.join(dataDir, rel);
      if (fs.existsSync(p)) return p;
    }
    return path.join(dataDir, candidates[0]);
  };
  return {
    reactions: pick(opts.reactionsPath, ['reactions.json', '../data/reactions.json']),
    scoresA: pick(opts.scoresAPath, ['scores-A.json', 'scoring/scores-A.json']),
    scoresB: pick(opts.scoresBPath, ['scores-B.json', 'scoring/scores-B.json']),
    keyA: pick(opts.keyAPath, ['key-A.json', 'scoring/key-A.json']),
    keyB: pick(opts.keyBPath, ['key-B.json', 'scoring/key-B.json']),
    prereg: pick(opts.preregPath, ['PREREGISTRATION-PHASE2.md'])
  };
}

function validateAndMapSheet(sheetLabel, scoresObj, keyObj, reactionsData, reactionsSha256) {
  if (!keyObj || typeof keyObj !== 'object' || !keyObj.key || typeof keyObj.key !== 'object') {
    throw new Error(`Invalid key file for sheet ${sheetLabel}: missing "key" object.`);
  }
  if (keyObj.source_sha256 !== reactionsSha256) {
    throw new Error(
      `SHA256 mismatch for key-${sheetLabel}: expected ${reactionsSha256}, got ${keyObj.source_sha256}`
    );
  }
  if (!scoresObj || !Array.isArray(scoresObj.scores)) {
    throw new Error(`Invalid scores file for sheet ${sheetLabel}: missing "scores" array.`);
  }

  const keyEntries = Object.entries(keyObj.key);
  const keyIds = new Set(keyEntries.map(([id]) => id));
  const seenScoreIds = new Set();
  const scoreById = new Map();

  for (const entry of scoresObj.scores) {
    if (!entry || typeof entry.id !== 'string') {
      throw new Error(`Invalid score entry in sheet ${sheetLabel}: missing string id.`);
    }
    if (seenScoreIds.has(entry.id)) {
      throw new Error(`Duplicate id "${entry.id}" in scores-${sheetLabel}.`);
    }
    seenScoreIds.add(entry.id);

    if (!keyIds.has(entry.id)) {
      throw new Error(`Unknown id "${entry.id}" in scores-${sheetLabel} not present in key-${sheetLabel}.`);
    }

    const sc = entry.score;
    if (sc !== null && (typeof sc !== 'number' || !Number.isInteger(sc) || sc < -3 || sc > 3)) {
      throw new Error(`Invalid score value ${JSON.stringify(sc)} for id "${entry.id}" in scores-${sheetLabel}.`);
    }
    scoreById.set(entry.id, sc);
  }

  for (const id of keyIds) {
    if (!seenScoreIds.has(id)) {
      throw new Error(`Missing id "${id}" from scores-${sheetLabel} (present in key-${sheetLabel}).`);
    }
  }

  const totalReactions = reactionsData.videos.reduce((acc, v) => acc + v.reactions.length, 0);
  if (keyEntries.length !== totalReactions) {
    throw new Error(
      `Key-${sheetLabel} has ${keyEntries.length} entries, but reactions.json has ${totalReactions} reactions.`
    );
  }

  const reactionScores = new Map();
  for (const [id, coord] of keyEntries) {
    if (!Array.isArray(coord) || coord.length !== 2) {
      throw new Error(`Invalid coordinate for id "${id}" in key-${sheetLabel}.`);
    }
    const [vi, ri] = coord;
    if (
      !Number.isInteger(vi) ||
      vi < 0 ||
      vi >= reactionsData.videos.length ||
      !Number.isInteger(ri) ||
      ri < 0 ||
      ri >= reactionsData.videos[vi].reactions.length
    ) {
      throw new Error(`Out-of-bounds coordinate [${vi}, ${ri}] for id "${id}" in key-${sheetLabel}.`);
    }
    const coordKey = `${vi}:${ri}`;
    if (reactionScores.has(coordKey)) {
      throw new Error(`Duplicate reaction mapping [${vi}, ${ri}] in key-${sheetLabel}.`);
    }
    reactionScores.set(coordKey, { id, score: scoreById.get(id) });
  }

  return reactionScores;
}

function computeWeightedKappa(pairs, weightType) {
  const n = pairs.length;
  if (n === 0) return null;
  const K = 7; // -3..+3
  const maxDist = K - 1;
  const O = Array.from({ length: K }, () => new Array(K).fill(0));
  const rowSum = new Array(K).fill(0);
  const colSum = new Array(K).fill(0);

  for (const [a, b] of pairs) {
    const i = a + 3;
    const j = b + 3;
    O[i][j] += 1;
    rowSum[i] += 1;
    colSum[j] += 1;
  }

  let obsDisagreement = 0;
  let expDisagreement = 0;
  for (let i = 0; i < K; i++) {
    for (let j = 0; j < K; j++) {
      const dist = Math.abs(i - j) / maxDist;
      const w = weightType === 'quadratic' ? dist * dist : dist;
      obsDisagreement += w * (O[i][j] / n);
      expDisagreement += w * ((rowSum[i] / n) * (colSum[j] / n));
    }
  }
  if (expDisagreement === 0) return 1.0;
  return 1 - obsDisagreement / expDisagreement;
}

function joinData(opts = {}) {
  const paths = resolveInputPaths(opts);
  const reactionsSha256 = sha256File(paths.reactions);
  const reactionsData = JSON.parse(fs.readFileSync(paths.reactions, 'utf8'));
  const scoresA = JSON.parse(fs.readFileSync(paths.scoresA, 'utf8'));
  const scoresB = JSON.parse(fs.readFileSync(paths.scoresB, 'utf8'));
  const keyA = JSON.parse(fs.readFileSync(paths.keyA, 'utf8'));
  const keyB = JSON.parse(fs.readFileSync(paths.keyB, 'utf8'));

  const mapA = validateAndMapSheet('A', scoresA, keyA, reactionsData, reactionsSha256);
  const mapB = validateAndMapSheet('B', scoresB, keyB, reactionsData, reactionsSha256);

  const bothNumericPairs = [];
  let nBothNull = 0;
  let nNullAOnly = 0;
  let nNullBOnly = 0;
  let nExact = 0;
  let nWithin1 = 0;
  const largeDisagreements = [];
  const joinedVideos = [];
  let nTotal = 0;
  let nScoredCombined = 0;

  reactionsData.videos.forEach((video, vi) => {
    const reactions = [];
    video.reactions.forEach((r, ri) => {
      nTotal += 1;
      const coordKey = `${vi}:${ri}`;
      const aEntry = mapA.get(coordKey);
      const bEntry = mapB.get(coordKey);
      if (!aEntry || !bEntry) {
        throw new Error(`Missing joined score at [${vi}, ${ri}].`);
      }
      const sA = aEntry.score;
      const sB = bEntry.score;

      let combined = null;
      if (sA !== null && sB !== null) {
        combined = (sA + sB) / 2;
        bothNumericPairs.push([sA, sB]);
        const diff = Math.abs(sA - sB);
        if (diff === 0) nExact += 1;
        if (diff <= 1) nWithin1 += 1;
        if (diff >= 3) {
          largeDisagreements.push({
            video_index: vi,
            reaction_index: ri,
            video_title: video.title,
            item: r.item,
            quote: r.quote,
            id_A: aEntry.id,
            id_B: bEntry.id,
            score_A: sA,
            score_B: sB,
            abs_diff: diff,
            combined_score: combined
          });
        }
      } else if (sA !== null && sB === null) {
        combined = sA;
        nNullBOnly += 1;
      } else if (sA === null && sB !== null) {
        combined = sB;
        nNullAOnly += 1;
      } else {
        nBothNull += 1;
      }

      if (combined !== null) nScoredCombined += 1;

      reactions.push({
        video_index: vi,
        reaction_index: ri,
        timestamp_seconds: r.timestamp_seconds,
        quote: r.quote,
        verbatim: r.verbatim,
        item: r.item,
        drinks_consumed_so_far: r.drinks_consumed_so_far,
        palate_cleanser_before: Boolean(r.palate_cleanser_before),
        id_A: aEntry.id,
        id_B: bEntry.id,
        score_A: sA,
        score_B: sB,
        score: combined
      });
    });

    const scoredCount = reactions.filter((x) => x.score !== null).length;
    joinedVideos.push({
      video_index: vi,
      title: video.title,
      channel: video.channel,
      url: video.url,
      date: video.date,
      runtime_seconds: video.runtime_seconds,
      co_tasting: Boolean(video.co_tasting),
      total_reactions: reactions.length,
      scored_reactions: scoredCount,
      reactions
    });
  });

  const nBothNumeric = bothNumericPairs.length;
  const agreement = {
    n_total: nTotal,
    n_both_numeric: nBothNumeric,
    n_both_null: nBothNull,
    n_null_one_only: nNullAOnly + nNullBOnly,
    n_null_A_only: nNullAOnly,
    n_null_B_only: nNullBOnly,
    n_scored_combined: nScoredCombined,
    n_dropped: nBothNull,
    exact_agreement_count: nExact,
    exact_agreement_rate: nBothNumeric > 0 ? nExact / nBothNumeric : null,
    within_1_count: nWithin1,
    within_1_rate: nBothNumeric > 0 ? nWithin1 / nBothNumeric : null,
    weighted_kappa_quadratic: computeWeightedKappa(bothNumericPairs, 'quadratic'),
    weighted_kappa_linear: computeWeightedKappa(bothNumericPairs, 'linear'),
    large_disagreements_ge_3: largeDisagreements
  };

  const inputSha256 = {
    'reactions.json': reactionsSha256,
    'scores-A.json': sha256File(paths.scoresA),
    'scores-B.json': sha256File(paths.scoresB),
    'key-A.json': sha256File(paths.keyA),
    'key-B.json': sha256File(paths.keyB)
  };
  if (fs.existsSync(paths.prereg)) {
    inputSha256['PREREGISTRATION-PHASE2.md'] = sha256File(paths.prereg);
  }

  return {
    input_sha256: inputSha256,
    agreement,
    videos: joinedVideos
  };
}

if (require.main === module) {
  const res = joinData();
  console.log(JSON.stringify({ input_sha256: res.input_sha256, agreement: res.agreement }, null, 2));
}

module.exports = {
  joinData,
  resolveInputPaths,
  sha256File,
  computeWeightedKappa
};
