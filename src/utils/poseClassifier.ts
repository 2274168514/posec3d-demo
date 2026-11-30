import type { ClassifierModel, ClassProb, PoseData, PosePrediction } from '../types';

function angleNorm(
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
): number {
  const v1x = a[0] - b[0];
  const v1y = a[1] - b[1];
  const v2x = c[0] - b[0];
  const v2y = c[1] - b[1];
  const n1 = Math.hypot(v1x, v1y);
  const n2 = Math.hypot(v2x, v2y);
  if (n1 < 1e-4 || n2 < 1e-4) return 0.5;
  const cosVal = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (n1 * n2)));
  return Math.acos(cosVal) / Math.PI;
}

function percentile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (q / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/**
 * Extract the 75-dim resolution/position-invariant clip feature vector.
 * Matches demo/scripts/prepare_samples.py::extract_clip_feature_vector.
 */
export function extractClipFeatureVector(pose: PoseData): number[] {
  const frameFeats: number[][] = [];

  for (const frame of pose.frames) {
    const pts = frame.keypoints;
    if (pts.length < 17) continue;

    let validCount = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let j = 0; j < 17; j += 1) {
      const [x, y, sc] = pts[j];
      if (sc >= 0.3) {
        validCount += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    if (validCount < 8) continue;
    if (Math.min(pts[5][2], pts[6][2], pts[11][2], pts[12][2]) < 0.2) continue;

    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const shX = 0.5 * (pts[5][0] + pts[6][0]);
    const shY = 0.5 * (pts[5][1] + pts[6][1]);
    const hipX = 0.5 * (pts[11][0] + pts[12][0]);
    const hipY = 0.5 * (pts[11][1] + pts[12][1]);
    const ankX = 0.5 * (pts[15][0] + pts[16][0]);
    const ankY = 0.5 * (pts[15][1] + pts[16][1]);
    const wrX = 0.5 * (pts[9][0] + pts[10][0]);
    const wrY = 0.5 * (pts[9][1] + pts[10][1]);

    const torsoLen = Math.hypot(shX - hipX, shY - hipY);
    const bodyScale = Math.max(spanX, spanY, torsoLen * 2.0, 1e-3);

    const torsoDx = Math.abs(shX - hipX) / bodyScale;
    const torsoDy = (hipY - shY) / bodyScale;
    const torsoAngle = Math.atan2(Math.abs(shX - hipX), Math.max(1e-4, hipY - shY)) / Math.PI;
    const bodyAspect = Math.abs(ankX - shX) / (Math.abs(ankY - shY) + 0.15 * bodyScale);
    const wristRelY = (wrY - shY) / bodyScale;
    const wristSpread = Math.hypot(pts[9][0] - pts[10][0], pts[9][1] - pts[10][1]) / bodyScale;
    const wristShDist = Math.hypot(wrX - shX, wrY - shY) / bodyScale;

    const elbowL = angleNorm(pts[5], pts[7], pts[9]);
    const elbowR = angleNorm(pts[6], pts[8], pts[10]);
    const elbowMean = 0.5 * (elbowL + elbowR);

    const kneeL = angleNorm(pts[11], pts[13], pts[15]);
    const kneeR = angleNorm(pts[12], pts[14], pts[16]);
    const kneeAsym = Math.abs(kneeL - kneeR);
    const ankleSpread = Math.hypot(pts[15][0] - pts[16][0], pts[15][1] - pts[16][1]) / bodyScale;
    const hipHeight = (ankY - hipY) / bodyScale;

    frameFeats.push([
      torsoDx,
      torsoDy,
      torsoAngle,
      bodyAspect,
      wristRelY,
      wristSpread,
      wristShDist,
      elbowL,
      elbowR,
      elbowMean,
      kneeL,
      kneeR,
      kneeAsym,
      ankleSpread,
      hipHeight,
    ]);
  }

  const dim = 15;
  if (frameFeats.length === 0) {
    return new Array(dim * 5).fill(0);
  }

  const n = frameFeats.length;
  const mean = new Array<number>(dim).fill(0);
  const std = new Array<number>(dim).fill(0);
  const iqr90 = new Array<number>(dim).fill(0);
  const mn = new Array<number>(dim).fill(Infinity);
  const mx = new Array<number>(dim).fill(-Infinity);

  for (let d = 0; d < dim; d += 1) {
    const col: number[] = [];
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      const v = frameFeats[i][d];
      col.push(v);
      sum += v;
      if (v < mn[d]) mn[d] = v;
      if (v > mx[d]) mx[d] = v;
    }
    const m = sum / n;
    mean[d] = m;

    let sq = 0;
    for (let i = 0; i < n; i += 1) {
      const diff = col[i] - m;
      sq += diff * diff;
    }
    std[d] = Math.sqrt(sq / n);

    col.sort((a, b) => a - b);
    iqr90[d] = percentile(col, 90) - percentile(col, 10);
  }

  return [...mean, ...std, ...iqr90, ...mn, ...mx];
}

export function classifyPose(pose: PoseData, model: ClassifierModel): PosePrediction {
  const x = extractClipFeatureVector(pose);
  const xn = x.map((v, i) => (v - model.featureMean[i]) / model.featureStd[i]);

  const logits = model.weights.map((w, c) => {
    let acc = model.bias[c];
    for (let i = 0; i < xn.length; i += 1) {
      acc += w[i] * xn[i];
    }
    return acc;
  });

  const maxLogit = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(v - maxLogit));
  const sumExp = exps.reduce((a, b) => a + b, 0);

  const probs: ClassProb[] = model.classes.map((cls, idx) => ({
    cls,
    labelZh: model.labelsZh[idx],
    prob: exps[idx] / sumExp,
  }));

  probs.sort((a, b) => b.prob - a.prob);
  const top = probs[0];

  return {
    predClass: top.cls,
    predLabelZh: top.labelZh,
    conf: top.prob,
    probs,
  };
}
