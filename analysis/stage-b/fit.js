'use strict';

const fs = require('fs');
const path = require('path');
const { joinData, sha256File } = require('./join');
const { generateAlcoholLabelsFile, buildLabelMap, annotateAlcohol } = require('./alcohol');

const SEED = 20261129;
const N_PERMUTATIONS = 10000;
const N_BOOTSTRAPS = 2000;
const SHRINKAGE_LAMBDA = 1.0;

/**
 * Deterministic PRNG (Mulberry32) so all runs are byte-identical.
 */
function createRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randNormal(rng) {
  let u1 = rng();
  let u2 = rng();
  while (u1 <= 1e-12) u1 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

function shuffleInPlace(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function quantile(sortedArr, q) {
  if (sortedArr.length === 0) return null;
  const pos = (sortedArr.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (base + 1 < sortedArr.length) {
    return sortedArr[base] + rest * (sortedArr[base + 1] - sortedArr[base]);
  }
  return sortedArr[base];
}

function ci95(values) {
  const arr = values.filter((x) => Number.isFinite(x)).slice().sort((a, b) => a - b);
  if (arr.length === 0) return [null, null];
  return [quantile(arr, 0.025), quantile(arr, 0.975)];
}

function solveLinear2x2(a11, a12, a21, a22, b1, b2) {
  const det = a11 * a22 - a12 * a21;
  if (Math.abs(det) < 1e-12) return null;
  return [(b1 * a22 - b2 * a12) / det, (a11 * b2 - a21 * b1) / det];
}

function solveLinear3x3(A, b) {
  const M = [
    [A[0][0], A[0][1], A[0][2], b[0]],
    [A[1][0], A[1][1], A[1][2], b[1]],
    [A[2][0], A[2][1], A[2][2], b[2]]
  ];
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let r = col + 1; r < 3; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-12) return null;
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const div = M[col][col];
    for (let j = col; j < 4; j++) M[col][j] /= div;
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j < 4; j++) M[r][j] -= factor * M[col][j];
    }
  }
  return [M[0][3], M[1][3], M[2][3]];
}

/**
 * Extract scored reactions per video with flat numeric arrays for fast fitting.
 */
function prepareScoredVideos(annotatedVideos) {
  const out = [];
  for (const v of annotatedVideos) {
    const scored = v.reactions.filter((r) => r.score !== null && r.score !== undefined);
    if (scored.length === 0) continue;
    const ns = new Float64Array(scored.length);
    const alcs = new Float64Array(scored.length);
    const scores = new Float64Array(scored.length);
    const palates = new Float64Array(scored.length);
    for (let i = 0; i < scored.length; i++) {
      ns[i] = scored[i].drinks_consumed_so_far;
      alcs[i] = scored[i].alc_so_far || 0;
      scores[i] = scored[i].score;
      palates[i] = scored[i].palate_cleanser_before ? 1 : 0;
    }
    out.push({
      video_index: v.video_index,
      title: v.title,
      has_alcohol: Boolean(v.has_alcohol),
      scored_reactions: scored.length,
      eligible_lovo: scored.length >= 3,
      reactions: scored,
      ns,
      alcs,
      scores,
      palates
    });
  }
  return out;
}

/**
 * M0: constant per-video s = a_video, shrunk toward pooled mu_a.
 */
function fitM0(videos, lambda = SHRINKAGE_LAMBDA) {
  let num = 0;
  let den = 0;
  for (let vi = 0; vi < videos.length; vi++) {
    const sc = videos[vi].scores;
    const m = sc.length;
    let sumS = 0;
    for (let i = 0; i < m; i++) sumS += sc[i];
    const denom = m + lambda;
    num += sumS / denom;
    den += m / denom;
  }
  const muA = den > 0 ? num / den : 0;
  const aVideo = new Map();
  let sse = 0;
  for (let vi = 0; vi < videos.length; vi++) {
    const v = videos[vi];
    const sc = v.scores;
    const m = sc.length;
    let sumS = 0;
    for (let i = 0; i < m; i++) sumS += sc[i];
    const av = (sumS + lambda * muA) / (m + lambda);
    aVideo.set(v.video_index, av);
    for (let i = 0; i < m; i++) {
      const e = sc[i] - av;
      sse += e * e;
    }
  }
  return {
    name: 'M0',
    mu_a: muA,
    a_video: aVideo,
    sse,
    predictUnseen: () => muA
  };
}

/**
 * M1: item only s = item_mean, shrunk toward pooled mu_item.
 */
function fitM1(videos, lambda = SHRINKAGE_LAMBDA) {
  const itemStats = new Map();
  for (const v of videos) {
    for (const r of v.reactions) {
      let st = itemStats.get(r.item);
      if (!st) {
        st = { count: 0, sum: 0 };
        itemStats.set(r.item, st);
      }
      st.count += 1;
      st.sum += r.score;
    }
  }
  let num = 0;
  let den = 0;
  for (const st of itemStats.values()) {
    const denom = st.count + lambda;
    num += st.sum / denom;
    den += st.count / denom;
  }
  const muItem = den > 0 ? num / den : 0;
  const itemMeans = new Map();
  for (const [item, st] of itemStats.entries()) {
    itemMeans.set(item, (st.sum + lambda * muItem) / (st.count + lambda));
  }
  let sse = 0;
  for (const v of videos) {
    for (const r of v.reactions) {
      const pred = itemMeans.get(r.item);
      const e = r.score - pred;
      sse += e * e;
    }
  }
  return {
    name: 'M1',
    mu_item: muItem,
    item_means: itemMeans,
    sse,
    predictUnseen: (r) => (itemMeans.has(r.item) ? itemMeans.get(r.item) : muItem)
  };
}

/**
 * M2: linear in n: s = a_video + b * n, with a_video shrunk toward mu_a.
 */
function fitM2(videos, lambda = SHRINKAGE_LAMBDA) {
  let a11 = 0;
  let a12 = 0;
  let a22 = 0;
  let rhs1 = 0;
  let rhs2 = 0;

  for (let vi = 0; vi < videos.length; vi++) {
    const ns = videos[vi].ns;
    const sc = videos[vi].scores;
    const m = ns.length;
    let sumN = 0;
    let sumS = 0;
    for (let i = 0; i < m; i++) {
      sumN += ns[i];
      sumS += sc[i];
    }
    const denom = m + lambda;
    const c0 = sumS / denom;
    const cb = -sumN / denom;
    const cm = lambda / denom;

    for (let i = 0; i < m; i++) {
      const x1 = ns[i] + cb;
      const x2 = cm;
      const y = sc[i] - c0;
      a11 += x1 * x1;
      a12 += x1 * x2;
      a22 += x2 * x2;
      rhs1 += x1 * y;
      rhs2 += x2 * y;
    }
    const p1 = cb;
    const p2 = cm - 1;
    const py = -c0;
    a11 += lambda * p1 * p1;
    a12 += lambda * p1 * p2;
    a22 += lambda * p2 * p2;
    rhs1 += lambda * p1 * py;
    rhs2 += lambda * p2 * py;
  }

  const sol = solveLinear2x2(a11, a12, a12, a22, rhs1, rhs2);
  let b = 0;
  let muA = 0;
  if (sol) {
    b = sol[0];
    muA = sol[1];
  } else {
    muA = fitM0(videos, lambda).mu_a;
  }

  const aVideo = new Map();
  let sse = 0;
  for (let vi = 0; vi < videos.length; vi++) {
    const v = videos[vi];
    const ns = v.ns;
    const sc = v.scores;
    const m = ns.length;
    let sumN = 0;
    let sumS = 0;
    for (let i = 0; i < m; i++) {
      sumN += ns[i];
      sumS += sc[i];
    }
    const av = (sumS - b * sumN + lambda * muA) / (m + lambda);
    aVideo.set(v.video_index, av);
    for (let i = 0; i < m; i++) {
      const e = sc[i] - (av + b * ns[i]);
      sse += e * e;
    }
  }

  return {
    name: 'M2',
    mu_a: muA,
    b,
    a_video: aVideo,
    sse,
    predictUnseen: (r) => muA + b * r.drinks_consumed_so_far
  };
}

/**
 * Fast closed-form solver for saturating model given k (and optional g for M4).
 * s_hat = c * (1 - w) + a_v * w, with c constrained to [-3, 3].
 */
function solveSaturatingFast(videos, k, g, isM4, lambda = SHRINKAGE_LAMBDA) {
  const nV = videos.length;
  const sWWArr = new Float64Array(nV);
  const sWUArr = new Float64Array(nV);
  const sWSArr = new Float64Array(nV);
  const sUUArr = new Float64Array(nV);
  const sUSArr = new Float64Array(nV);
  const sSSArr = new Float64Array(nV);

  let a11 = 0;
  let a12 = 0;
  let a22 = 0;
  let rhs1 = 0;
  let rhs2 = 0;

  for (let vi = 0; vi < nV; vi++) {
    const v = videos[vi];
    const ns = v.ns;
    const alcs = v.alcs;
    const sc = v.scores;
    const m = ns.length;

    let sWW = 0;
    let sWU = 0;
    let sWS = 0;
    let sUU = 0;
    let sUS = 0;
    let sSS = 0;

    for (let i = 0; i < m; i++) {
      const rate = isM4 ? Math.max(0, k * (1 + g * alcs[i])) : k;
      const w = rate === 0 ? 1.0 : Math.exp(-rate * ns[i]);
      const u = 1.0 - w;
      const s = sc[i];
      sWW += w * w;
      sWU += w * u;
      sWS += w * s;
      sUU += u * u;
      sUS += u * s;
      sSS += s * s;
    }

    sWWArr[vi] = sWW;
    sWUArr[vi] = sWU;
    sWSArr[vi] = sWS;
    sUUArr[vi] = sUU;
    sUSArr[vi] = sUS;
    sSSArr[vi] = sSS;

    const denom = sWW + lambda;
    const c0 = sWS / denom;
    const cc = -sWU / denom;
    const cm = lambda / denom;

    // Exact quadratic form using sufficient statistics (no second loop over reactions!)
    // sum (u + w*cc)^2 = sUU + 2*cc*sWU + cc*cc*sWW
    // sum (u + w*cc)*(w*cm) = cm*(sWU + cc*sWW)
    // sum (w*cm)^2 = cm*cm*sWW
    // sum (u + w*cc)*(s - w*c0) = sUS - c0*sWU + cc*(sWS - c0*sWW)
    // sum (w*cm)*(s - w*c0) = cm*(sWS - c0*sWW)
    a11 += sUU + 2 * cc * sWU + cc * cc * sWW + lambda * cc * cc;
    a12 += cm * (sWU + cc * sWW) + lambda * cc * (cm - 1);
    a22 += cm * cm * sWW + lambda * (cm - 1) * (cm - 1);
    rhs1 += sUS - c0 * sWU + cc * (sWS - c0 * sWW) - lambda * cc * c0;
    rhs2 += cm * (sWS - c0 * sWW) - lambda * (cm - 1) * c0;
  }

  function evalFixedC(cFixed) {
    let numM = 0;
    let denM = 0;
    for (let vi = 0; vi < nV; vi++) {
      const denom = sWWArr[vi] + lambda;
      const sWY = sWSArr[vi] - cFixed * sWUArr[vi];
      numM += sWY / denom;
      denM += sWWArr[vi] / denom;
    }
    const muA = denM > 1e-12 ? numM / denM : 0;
    let sse = 0;
    let pen = 0;
    for (let vi = 0; vi < nV; vi++) {
      const sWW = sWWArr[vi];
      const sWU = sWUArr[vi];
      const sWS = sWSArr[vi];
      const sUU = sUUArr[vi];
      const sUS = sUSArr[vi];
      const sSS = sSSArr[vi];
      const av = (sWS - cFixed * sWU + lambda * muA) / (sWW + lambda);
      // SSE_v = sum (s - c*u - av*w)^2
      const sseV =
        sSS +
        cFixed * cFixed * sUU +
        av * av * sWW -
        2 * cFixed * sUS -
        2 * av * sWS +
        2 * cFixed * av * sWU;
      sse += sseV > 0 ? sseV : 0;
      const d = av - muA;
      pen += lambda * d * d;
    }
    return { c: cFixed, mu_a: muA, sse, obj: sse + pen };
  }

  const sol = solveLinear2x2(a11, a12, a12, a22, rhs1, rhs2);
  if (sol && sol[0] >= -3 && sol[0] <= 3) {
    return evalFixedC(sol[0]);
  }
  const resNeg = evalFixedC(-3);
  const resPos = evalFixedC(3);
  const resZero = evalFixedC(0);
  let best = resNeg.obj <= resPos.obj ? resNeg : resPos;
  if (resZero.obj < best.obj) best = resZero;
  return best;
}

/**
 * M3: saturating s = c - (c - a_video) * exp(-k * n), k >= 0.
 */
function fitM3(videos, lambda = SHRINKAGE_LAMBDA) {
  const evalK = (k) => {
    const res = solveSaturatingFast(videos, k, 0, false, lambda);
    return { ...res, k };
  };

  const kGrid = [0];
  for (let i = 1; i <= 32; i++) {
    kGrid.push(0.005 * Math.pow(1000, (i - 1) / 31));
  }

  let bestIdx = 0;
  let bestRes = evalK(kGrid[0]);
  for (let i = 1; i < kGrid.length; i++) {
    const res = evalK(kGrid[i]);
    if (res.obj < bestRes.obj) {
      bestRes = res;
      bestIdx = i;
    }
  }

  let lo = bestIdx > 0 ? kGrid[bestIdx - 1] : 0;
  let hi = bestIdx + 1 < kGrid.length ? kGrid[bestIdx + 1] : kGrid[kGrid.length - 1];
  const phi = (Math.sqrt(5) - 1) / 2;
  let x1 = hi - phi * (hi - lo);
  let x2 = lo + phi * (hi - lo);
  let f1 = evalK(x1);
  let f2 = evalK(x2);

  for (let iter = 0; iter < 26; iter++) {
    if (f1.obj < f2.obj) {
      hi = x2;
      x2 = x1;
      f2 = f1;
      x1 = hi - phi * (hi - lo);
      f1 = evalK(x1);
    } else {
      lo = x1;
      x1 = x2;
      f1 = f2;
      x2 = lo + phi * (hi - lo);
      f2 = evalK(x2);
    }
  }

  const cand = f1.obj < f2.obj ? f1 : f2;
  if (cand.obj < bestRes.obj) bestRes = cand;

  const res0 = evalK(0);
  if (res0.obj <= bestRes.obj + 1e-10) {
    bestRes = res0;
  }

  return {
    name: 'M3',
    mu_a: bestRes.mu_a,
    c: bestRes.c,
    k: bestRes.k,
    sse: bestRes.sse,
    obj: bestRes.obj,
    predictUnseen: (r) => bestRes.c - (bestRes.c - bestRes.mu_a) * Math.exp(-bestRes.k * r.drinks_consumed_so_far)
  };
}

/**
 * M4: saturating with alcohol:
 * s = c - (c - a_video) * exp(-k * (1 + g * alc_so_far) * n), k >= 0.
 */
function fitM4(videos, lambda = SHRINKAGE_LAMBDA) {
  const evalKG = (k, g) => {
    const res = solveSaturatingFast(videos, k, g, true, lambda);
    return { ...res, k, g };
  };

  const m3 = fitM3(videos, lambda);
  let bestRes = evalKG(m3.k, 0);

  const kGrid = [0, 0.02, 0.08, 0.25, 0.7, 2.0];
  const gGrid = [-0.5, -0.15, 0, 0.2, 0.6, 1.5, 4.0];
  if (m3.k > 0) kGrid.push(m3.k);

  for (let i = 0; i < kGrid.length; i++) {
    for (let j = 0; j < gGrid.length; j++) {
      const res = evalKG(kGrid[i], gGrid[j]);
      if (res.obj < bestRes.obj) bestRes = res;
    }
  }

  let stepK = Math.max(0.05, bestRes.k * 0.5);
  let stepG = 0.3;
  for (let iter = 0; iter < 18; iter++) {
    let improved = false;
    const candidates = [
      [Math.max(0, bestRes.k + stepK), bestRes.g],
      [Math.max(0, bestRes.k - stepK), bestRes.g],
      [bestRes.k, Math.min(10, bestRes.g + stepG)],
      [bestRes.k, Math.max(-1, bestRes.g - stepG)]
    ];
    for (let cIdx = 0; cIdx < candidates.length; cIdx++) {
      const res = evalKG(candidates[cIdx][0], candidates[cIdx][1]);
      if (res.obj < bestRes.obj - 1e-10) {
        bestRes = res;
        improved = true;
      }
    }
    if (!improved) {
      stepK *= 0.5;
      stepG *= 0.5;
      if (stepK < 1e-4 && stepG < 1e-4) break;
    }
  }

  return {
    name: 'M4',
    mu_a: bestRes.mu_a,
    c: bestRes.c,
    k: bestRes.k,
    g: bestRes.g,
    sse: bestRes.sse,
    obj: bestRes.obj,
    predictUnseen: (r) => {
      const rate = Math.max(0, bestRes.k * (1 + bestRes.g * (r.alc_so_far || 0)));
      return bestRes.c - (bestRes.c - bestRes.mu_a) * Math.exp(-rate * r.drinks_consumed_so_far);
    }
  };
}

/**
 * M5: palate: s = a_video + b * n + d * palate_cleanser_before.
 */
function fitM5(videos, lambda = SHRINKAGE_LAMBDA) {
  const A = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0]
  ];
  const rhs = [0, 0, 0];

  for (let vi = 0; vi < videos.length; vi++) {
    const ns = videos[vi].ns;
    const ps = videos[vi].palates;
    const sc = videos[vi].scores;
    const m = ns.length;
    let sumN = 0;
    let sumP = 0;
    let sumS = 0;
    for (let i = 0; i < m; i++) {
      sumN += ns[i];
      sumP += ps[i];
      sumS += sc[i];
    }
    const denom = m + lambda;
    const c0 = sumS / denom;
    const cb = -sumN / denom;
    const cd = -sumP / denom;
    const cm = lambda / denom;

    for (let i = 0; i < m; i++) {
      const x0 = ns[i] + cb;
      const x1 = ps[i] + cd;
      const x2 = cm;
      const y = sc[i] - c0;
      rhs[0] += x0 * y;
      rhs[1] += x1 * y;
      rhs[2] += x2 * y;
      A[0][0] += x0 * x0;
      A[0][1] += x0 * x1;
      A[0][2] += x0 * x2;
      A[1][1] += x1 * x1;
      A[1][2] += x1 * x2;
      A[2][2] += x2 * x2;
    }
    const p0 = cb;
    const p1 = cd;
    const p2 = cm - 1;
    const py = -c0;
    rhs[0] += lambda * p0 * py;
    rhs[1] += lambda * p1 * py;
    rhs[2] += lambda * p2 * py;
    A[0][0] += lambda * p0 * p0;
    A[0][1] += lambda * p0 * p1;
    A[0][2] += lambda * p0 * p2;
    A[1][1] += lambda * p1 * p1;
    A[1][2] += lambda * p1 * p2;
    A[2][2] += lambda * p2 * p2;
  }
  A[1][0] = A[0][1];
  A[2][0] = A[0][2];
  A[2][1] = A[1][2];

  const sol = solveLinear3x3(A, rhs);
  let b = 0;
  let d = 0;
  let muA = 0;
  if (sol) {
    b = sol[0];
    d = sol[1];
    muA = sol[2];
  } else {
    const m2 = fitM2(videos, lambda);
    b = m2.b;
    muA = m2.mu_a;
  }

  let sse = 0;
  for (let vi = 0; vi < videos.length; vi++) {
    const ns = videos[vi].ns;
    const ps = videos[vi].palates;
    const sc = videos[vi].scores;
    const m = ns.length;
    let sumN = 0;
    let sumP = 0;
    let sumS = 0;
    for (let i = 0; i < m; i++) {
      sumN += ns[i];
      sumP += ps[i];
      sumS += sc[i];
    }
    const av = (sumS - b * sumN - d * sumP + lambda * muA) / (m + lambda);
    for (let i = 0; i < m; i++) {
      const e = sc[i] - (av + b * ns[i] + d * ps[i]);
      sse += e * e;
    }
  }

  return {
    name: 'M5',
    mu_a: muA,
    b,
    d,
    sse,
    predictUnseen: (r) => muA + b * r.drinks_consumed_so_far + d * (r.palate_cleanser_before ? 1 : 0)
  };
}

const MODEL_FITTERS = {
  M0: fitM0,
  M1: fitM1,
  M2: fitM2,
  M3: fitM3,
  M4: fitM4,
  M5: fitM5
};
const MODEL_NAMES = ['M0', 'M1', 'M2', 'M3', 'M4', 'M5'];

/**
 * Leave-one-video-out evaluation.
 * Videos with < 3 scored reactions take part in the pooled training fits only.
 * Optional onFoldHook(heldOutVideo, trainVideos) allows tests to assert isolation.
 */
function lovoEvaluate(scoredVideos, opts = {}) {
  const lambda = opts.lambda !== undefined ? opts.lambda : SHRINKAGE_LAMBDA;
  const onFoldHook = opts.onFoldHook || null;

  const evalVideos = scoredVideos.filter((v) => v.eligible_lovo);
  const perVideoErrors = [];

  for (const heldOut of evalVideos) {
    const trainVideos = scoredVideos.filter((v) => v.video_index !== heldOut.video_index);
    for (const tv of trainVideos) {
      if (tv.video_index === heldOut.video_index) {
        throw new Error(`LOVO leakage detected for video_index=${heldOut.video_index}`);
      }
    }
    if (onFoldHook) {
      onFoldHook(heldOut, trainVideos);
    }

    const row = {
      video_index: heldOut.video_index,
      title: heldOut.title,
      n_reactions: heldOut.reactions.length,
      abs_err_sum: {},
      mae: {}
    };

    for (const name of MODEL_NAMES) {
      const fitted = MODEL_FITTERS[name](trainVideos, lambda);
      let sumAbs = 0;
      for (const r of heldOut.reactions) {
        const pred = fitted.predictUnseen(r);
        sumAbs += Math.abs(r.score - pred);
      }
      row.abs_err_sum[name] = sumAbs;
      row.mae[name] = sumAbs / heldOut.reactions.length;
    }
    perVideoErrors.push(row);
  }

  const totalReactions = perVideoErrors.reduce((acc, r) => acc + r.n_reactions, 0);
  const overallMae = {};
  for (const name of MODEL_NAMES) {
    const sumAbs = perVideoErrors.reduce((acc, r) => acc + r.abs_err_sum[name], 0);
    overallMae[name] = totalReactions > 0 ? sumAbs / totalReactions : null;
  }

  return {
    n_eval_videos: evalVideos.length,
    n_eval_reactions: totalReactions,
    overall_mae: overallMae,
    per_video: perVideoErrors
  };
}

function bootstrapLovoDiffs(perVideoErrors, nBoot = N_BOOTSTRAPS, seed = SEED) {
  const rng = createRng(seed);
  const nV = perVideoErrors.length;
  const pairs = [
    ['M3', 'M0'],
    ['M3', 'M1'],
    ['M3', 'M2'],
    ['M4', 'M3'],
    ['M5', 'M2'],
    ['M2', 'M0'],
    ['M1', 'M0']
  ];
  const samples = {};
  for (const [a, b] of pairs) samples[`${a}-${b}`] = [];

  for (let r = 0; r < nBoot; r++) {
    let totN = 0;
    const sumErr = { M0: 0, M1: 0, M2: 0, M3: 0, M4: 0, M5: 0 };
    for (let i = 0; i < nV; i++) {
      const v = perVideoErrors[Math.floor(rng() * nV)];
      totN += v.n_reactions;
      for (const name of MODEL_NAMES) sumErr[name] += v.abs_err_sum[name];
    }
    for (const [a, b] of pairs) {
      samples[`${a}-${b}`].push((sumErr[a] - sumErr[b]) / totN);
    }
  }

  const out = {};
  for (const [a, b] of pairs) {
    const key = `${a}-${b}`;
    const totalN = perVideoErrors.reduce((acc, v) => acc + v.n_reactions, 0);
    const obsA = perVideoErrors.reduce((acc, v) => acc + v.abs_err_sum[a], 0) / totalN;
    const obsB = perVideoErrors.reduce((acc, v) => acc + v.abs_err_sum[b], 0) / totalN;
    const [lo, hi] = ci95(samples[key]);
    out[key] = { diff: obsA - obsB, ci_low: lo, ci_high: hi };
  }
  return out;
}

function bootstrapParameters(scoredVideos, nBoot = N_BOOTSTRAPS, seed = SEED) {
  const rng = createRng(seed + 17);
  const nV = scoredVideos.length;
  const bArr = new Array(nBoot);
  const cArr = new Array(nBoot);
  const kArr = new Array(nBoot);
  const gArr = new Array(nBoot);
  const dArr = new Array(nBoot);

  const sample = new Array(nV);
  for (let r = 0; r < nBoot; r++) {
    for (let i = 0; i < nV; i++) {
      sample[i] = scoredVideos[Math.floor(rng() * nV)];
    }
    const m2 = fitM2(sample);
    const m3 = fitM3(sample);
    const m4 = fitM4(sample);
    const m5 = fitM5(sample);
    bArr[r] = m2.b;
    cArr[r] = m3.c;
    kArr[r] = m3.k;
    gArr[r] = m4.g;
    dArr[r] = m5.d;
  }

  return {
    b_M2: ci95(bArr),
    c_M3: ci95(cArr),
    k_M3: ci95(kArr),
    g_M4: ci95(gArr),
    d_M5: ci95(dArr)
  };
}

/**
 * T1: within-video permutation of score order (10,000 permutations, seed 20261129), one-sided.
 */
function runT1(scoredVideos, bObs, nPerm = N_PERMUTATIONS, seed = SEED) {
  const rng = createRng(seed);
  let geCount = 0;

  const vTemplates = scoredVideos.map((v) => ({
    ns: v.ns,
    scores: Array.from(v.scores)
  }));

  for (let p = 0; p < nPerm; p++) {
    let a11 = 0;
    let a12 = 0;
    let a22 = 0;
    let rhs1 = 0;
    let rhs2 = 0;
    const lambda = SHRINKAGE_LAMBDA;

    for (let vi = 0; vi < vTemplates.length; vi++) {
      const vt = vTemplates[vi];
      const m = vt.ns.length;
      const permScores = vt.scores.slice();
      shuffleInPlace(permScores, rng);

      let sumN = 0;
      let sumS = 0;
      for (let i = 0; i < m; i++) {
        sumN += vt.ns[i];
        sumS += permScores[i];
      }
      const denom = m + lambda;
      const c0 = sumS / denom;
      const cb = -sumN / denom;
      const cm = lambda / denom;

      for (let i = 0; i < m; i++) {
        const x1 = vt.ns[i] + cb;
        const x2 = cm;
        const y = permScores[i] - c0;
        a11 += x1 * x1;
        a12 += x1 * x2;
        a22 += x2 * x2;
        rhs1 += x1 * y;
        rhs2 += x2 * y;
      }
      const p1 = cb;
      const p2 = cm - 1;
      const py = -c0;
      a11 += lambda * p1 * p1;
      a12 += lambda * p1 * p2;
      a22 += lambda * p2 * p2;
      rhs1 += lambda * p1 * py;
      rhs2 += lambda * p2 * py;
    }

    const sol = solveLinear2x2(a11, a12, a12, a22, rhs1, rhs2);
    const bPerm = sol ? sol[0] : 0;
    if (bPerm >= bObs - 1e-12) geCount += 1;
  }

  const pValue = (geCount + 1) / (nPerm + 1);
  let verdict = 'Inconclusive';
  if (bObs > 0 && pValue < 0.05) {
    verdict = 'Supported';
  } else if (bObs <= 0 && pValue > 0.5) {
    verdict = 'Contradicted';
  }

  return {
    b_obs: bObs,
    n_permutations: nPerm,
    seed,
    ge_count: geCount,
    p_value: pValue,
    verdict,
    rule: 'Supported: b > 0 and permutation p < 0.05. Contradicted: b <= 0 with p > 0.5. Inconclusive: anything else.'
  };
}

function binomialUpperTail(k, n) {
  if (n === 0) return 1.0;
  if (k <= 0) return 1.0;
  if (k > n) return 0.0;
  let prob = 0;
  const logHalfN = n * Math.log(0.5);
  let logComb = 0;
  for (let i = 0; i <= n; i++) {
    if (i > 0) {
      logComb += Math.log(n - i + 1) - Math.log(i);
    }
    if (i >= k) {
      prob += Math.exp(logComb + logHalfN);
    }
  }
  return Math.min(1.0, prob);
}

/**
 * T4: repeated items within a video, as pairs of (first score, last score).
 */
function runT4(scoredVideos) {
  const pairs = [];
  for (const v of scoredVideos) {
    const byItem = new Map();
    for (const r of v.reactions) {
      if (!byItem.has(r.item)) byItem.set(r.item, []);
      byItem.get(r.item).push(r);
    }
    for (const [item, list] of byItem.entries()) {
      if (list.length >= 2) {
        const first = list[0];
        const last = list[list.length - 1];
        const diff = last.score - first.score;
        pairs.push({
          video_index: v.video_index,
          video_title: v.title,
          item,
          n_occurrences: list.length,
          first_n: first.drinks_consumed_so_far,
          last_n: last.drinks_consumed_so_far,
          first_score: first.score,
          last_score: last.score,
          change: diff
        });
      }
    }
  }

  let nPos = 0;
  let nNeg = 0;
  let nTie = 0;
  let sumChange = 0;
  for (const p of pairs) {
    sumChange += p.change;
    if (p.change > 0) nPos += 1;
    else if (p.change < 0) nNeg += 1;
    else nTie += 1;
  }
  const nPairs = pairs.length;
  const nNonZero = nPos + nNeg;
  const meanChange = nPairs > 0 ? sumChange / nPairs : null;
  const pValue = binomialUpperTail(nPos, nNonZero);
  const majority = nPairs > 0 && nPos > nPairs / 2;
  const verdict = majority && pValue < 0.05 ? 'Supported' : 'Not supported';

  return {
    n_pairs: nPairs,
    n_pos: nPos,
    n_neg: nNeg,
    n_tie: nTie,
    n_nonzero: nNonZero,
    mean_change: meanChange,
    sign_test_p: pValue,
    verdict,
    rule: 'Supported: last > first in a majority of pairs, sign-test p < 0.05.',
    pairs
  };
}

/**
 * T5: edge cases — every video whose last scored reaction is <= -1,
 * and every video where M0 or M1 beats M3.
 */
function runT5(scoredVideos, lovoPerVideo) {
  const lastLeNeg1 = [];
  for (const v of scoredVideos) {
    const last = v.reactions[v.reactions.length - 1];
    if (last.score <= -1) {
      lastLeNeg1.push({
        video_index: v.video_index,
        video_title: v.title,
        scored_reactions: v.scored_reactions,
        last_item: last.item,
        last_n: last.drinks_consumed_so_far,
        last_score: last.score,
        last_quote: last.quote
      });
    }
  }

  const m0OrM1BeatsM3 = [];
  for (const row of lovoPerVideo) {
    const m0Beats = row.mae.M0 < row.mae.M3;
    const m1Beats = row.mae.M1 < row.mae.M3;
    if (m0Beats || m1Beats) {
      m0OrM1BeatsM3.push({
        video_index: row.video_index,
        video_title: row.title,
        n_reactions: row.n_reactions,
        mae_M0: row.mae.M0,
        mae_M1: row.mae.M1,
        mae_M3: row.mae.M3,
        m0_beats_m3: m0Beats,
        m1_beats_m3: m1Beats
      });
    }
  }

  return {
    last_scored_le_neg1: lastLeNeg1,
    m0_or_m1_beats_m3: m0OrM1BeatsM3
  };
}

/**
 * Full Stage B analysis pipeline on a list of annotated videos.
 */
function runAnalysisPipeline(annotatedVideos, opts = {}) {
  const nPerm = opts.nPermutations !== undefined ? opts.nPermutations : N_PERMUTATIONS;
  const nBoot = opts.nBootstraps !== undefined ? opts.nBootstraps : N_BOOTSTRAPS;
  const seed = opts.seed !== undefined ? opts.seed : SEED;

  const scoredVideos = prepareScoredVideos(annotatedVideos);
  const fullFits = {};
  for (const name of MODEL_NAMES) {
    fullFits[name] = MODEL_FITTERS[name](scoredVideos);
  }

  const lovo = lovoEvaluate(scoredVideos, { onFoldHook: opts.onFoldHook });
  const lovoDiffs = bootstrapLovoDiffs(lovo.per_video, nBoot, seed);
  const paramCis = bootstrapParameters(scoredVideos, nBoot, seed);

  const firstScores = scoredVideos.map((v) => v.reactions[0].score);
  const firstReactionMean = firstScores.reduce((a, b) => a + b, 0) / firstScores.length;

  const t1 = runT1(scoredVideos, fullFits.M2.b, nPerm, seed);

  const m3Mae = lovo.overall_mae.M3;
  const condLowerThanM0M1M2 =
    m3Mae < lovo.overall_mae.M0 && m3Mae < lovo.overall_mae.M1 && m3Mae < lovo.overall_mae.M2;
  const m3MinusM2 = lovoDiffs['M3-M2'];
  const condM3M2CiExcludes0 = m3MinusM2.ci_high < 0;
  const condKCiExcludes0 = paramCis.k_M3[0] > 1e-6;
  const condCCiAboveFirst = paramCis.c_M3[0] > firstReactionMean;
  const t2Supported =
    condLowerThanM0M1M2 && condM3M2CiExcludes0 && condKCiExcludes0 && condCCiAboveFirst;

  const t2 = {
    c: fullFits.M3.c,
    c_ci: paramCis.c_M3,
    k: fullFits.M3.k,
    k_ci: paramCis.k_M3,
    first_reaction_mean: firstReactionMean,
    m3_minus_m2: m3MinusM2,
    conditions: {
      m3_lower_than_m0_m1_m2: condLowerThanM0M1M2,
      m3_minus_m2_ci_excludes_0: condM3M2CiExcludes0,
      k_ci_excludes_0: condKCiExcludes0,
      c_ci_above_first_reaction_mean: condCCiAboveFirst
    },
    verdict: t2Supported ? 'Supported' : 'Not supported',
    rule: 'Supported: M3 has lower LOVO error than M0, M1 and M2; CI on M3-M2 excludes 0; k 95% CI excludes 0; c 95% CI lies above pooled mean of each video first scored reaction. Not supported: any condition fails.'
  };

  const m4MinusM3 = lovoDiffs['M4-M3'];
  const condM4BeatsM3 = lovo.overall_mae.M4 < lovo.overall_mae.M3;
  const condM4M3CiExcludes0 = m4MinusM3.ci_high < 0;
  const condGPos = fullFits.M4.g > 0;
  const t3Supported = condM4BeatsM3 && condM4M3CiExcludes0 && condGPos;

  const noAlcoholVideos = scoredVideos.filter((v) => !v.has_alcohol);
  let noAlcoholM3 = null;
  if (noAlcoholVideos.length > 0) {
    const m3NoAlc = fitM3(noAlcoholVideos);
    const rngNoAlc = createRng(seed + 101);
    const kNoAlcBoot = new Array(nBoot);
    const cNoAlcBoot = new Array(nBoot);
    const samp = new Array(noAlcoholVideos.length);
    for (let r = 0; r < nBoot; r++) {
      for (let i = 0; i < noAlcoholVideos.length; i++) {
        samp[i] = noAlcoholVideos[Math.floor(rngNoAlc() * noAlcoholVideos.length)];
      }
      const fitR = fitM3(samp);
      kNoAlcBoot[r] = fitR.k;
      cNoAlcBoot[r] = fitR.c;
    }
    noAlcoholM3 = {
      n_videos: noAlcoholVideos.length,
      n_reactions: noAlcoholVideos.reduce((acc, v) => acc + v.scored_reactions, 0),
      c: m3NoAlc.c,
      c_ci: ci95(cNoAlcBoot),
      k: m3NoAlc.k,
      k_ci: ci95(kNoAlcBoot),
      mu_a: m3NoAlc.mu_a
    };
  }

  const t3 = {
    g: fullFits.M4.g,
    g_ci: paramCis.g_M4,
    k_M4: fullFits.M4.k,
    c_M4: fullFits.M4.c,
    m4_minus_m3: m4MinusM3,
    conditions: {
      m4_beats_m3: condM4BeatsM3,
      m4_minus_m3_ci_excludes_0: condM4M3CiExcludes0,
      g_gt_0: condGPos
    },
    no_alcohol_m3: noAlcoholM3,
    verdict: t3Supported ? 'Supported' : 'Not supported',
    rule: 'Supported: M4 beats M3 on LOVO error, with CI excluding 0, and g > 0.'
  };

  const t4 = runT4(scoredVideos);
  const t5 = runT5(scoredVideos, lovo.per_video);

  const totalScored = scoredVideos.reduce((acc, v) => acc + v.scored_reactions, 0);
  const residualSdM3 = totalScored > 0 ? Math.sqrt(fullFits.M3.sse / totalScored) : 1.0;

  const modelsSummary = {
    n_videos_total: scoredVideos.length,
    n_videos_lovo: lovo.n_eval_videos,
    n_reactions_total: totalScored,
    n_reactions_lovo: lovo.n_eval_reactions,
    residual_sd_M3: residualSdM3,
    models: {
      M0: { lovo_mae: lovo.overall_mae.M0, mu_a: fullFits.M0.mu_a, sse: fullFits.M0.sse },
      M1: { lovo_mae: lovo.overall_mae.M1, mu_item: fullFits.M1.mu_item, sse: fullFits.M1.sse },
      M2: { lovo_mae: lovo.overall_mae.M2, mu_a: fullFits.M2.mu_a, b: fullFits.M2.b, b_ci: paramCis.b_M2, sse: fullFits.M2.sse },
      M3: { lovo_mae: lovo.overall_mae.M3, mu_a: fullFits.M3.mu_a, c: fullFits.M3.c, c_ci: paramCis.c_M3, k: fullFits.M3.k, k_ci: paramCis.k_M3, sse: fullFits.M3.sse },
      M4: { lovo_mae: lovo.overall_mae.M4, mu_a: fullFits.M4.mu_a, c: fullFits.M4.c, k: fullFits.M4.k, g: fullFits.M4.g, g_ci: paramCis.g_M4, sse: fullFits.M4.sse },
      M5: { lovo_mae: lovo.overall_mae.M5, mu_a: fullFits.M5.mu_a, b: fullFits.M5.b, d: fullFits.M5.d, d_ci: paramCis.d_M5, sse: fullFits.M5.sse }
    },
    lovo_diffs: lovoDiffs
  };

  return {
    models_summary: modelsSummary,
    t1,
    t2,
    t3,
    t4,
    t5
  };
}

function getCodeHashes(baseDir = __dirname) {
  const files = ['join.js', 'alcohol.js', 'fit.js', 'controls.js', 'tables.js', 'test.js'];
  const hashes = {};
  for (const f of files) {
    const p = path.join(baseDir, f);
    if (fs.existsSync(p)) {
      hashes[f] = sha256File(p);
    }
  }
  return hashes;
}

if (require.main === module) {
  const joined = joinData();
  const alcReport = generateAlcoholLabelsFile();
  const labelMap = buildLabelMap(alcReport);
  const annotated = annotateAlcohol(joined.videos, labelMap);
  const realResults = runAnalysisPipeline(annotated);
  console.log(JSON.stringify({
    models: realResults.models_summary.models,
    lovo_diffs: realResults.models_summary.lovo_diffs,
    t1: { b_obs: realResults.t1.b_obs, p_value: realResults.t1.p_value, verdict: realResults.t1.verdict },
    t2: { c: realResults.t2.c, c_ci: realResults.t2.c_ci, k: realResults.t2.k, k_ci: realResults.t2.k_ci, verdict: realResults.t2.verdict },
    t3: { g: realResults.t3.g, m4_minus_m3: realResults.t3.m4_minus_m3, verdict: realResults.t3.verdict },
    t4: { n_pairs: realResults.t4.n_pairs, mean_change: realResults.t4.mean_change, sign_test_p: realResults.t4.sign_test_p, verdict: realResults.t4.verdict }
  }, null, 2));
}

module.exports = {
  SEED,
  N_PERMUTATIONS,
  N_BOOTSTRAPS,
  SHRINKAGE_LAMBDA,
  createRng,
  randNormal,
  shuffleInPlace,
  prepareScoredVideos,
  fitM0,
  fitM1,
  fitM2,
  fitM3,
  fitM4,
  fitM5,
  lovoEvaluate,
  runAnalysisPipeline,
  getCodeHashes
};
