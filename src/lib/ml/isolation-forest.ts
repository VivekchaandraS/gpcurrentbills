/**
 * Isolation Forest, implemented from scratch in TypeScript.
 *
 * Random isolation trees split on a random feature at a random value between
 * the observed min and max. Points that get isolated with short path lengths
 * are anomalous. Score uses the standard normalisation:
 *   s(x, n) = 2 ^ (-E[h(x)] / c(n))
 */

import { rng } from "./random-forest";

export interface IsolationOptions {
  trees: number;
  sampleSize: number;
  seed: number;
  /** expected share of unusual records, used to place the score cut-off */
  contamination: number;
}

export const DEFAULT_ISOLATION_OPTIONS: IsolationOptions = {
  trees: 120,
  sampleSize: 256,
  seed: 7,
  contamination: 0.05,
};

type INode =
  | { leaf: true; size: number }
  | { leaf: false; feature: number; split: number; left: INode; right: INode };

export interface TrainedIsolationForest {
  trees: INode[];
  featureNames: string[];
  heightLimit: number;
  sampleSize: number;
  options: IsolationOptions;
}

/** Average path length of an unsuccessful BST search — the c(n) normaliser. */
function cFactor(n: number) {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  return 2 * (Math.log(n - 1) + 0.5772156649) - (2 * (n - 1)) / n;
}

function buildITree(X: number[][], idx: number[], depth: number, limit: number, rand: () => number): INode {
  if (depth >= limit || idx.length <= 1) return { leaf: true, size: idx.length };

  const nFeatures = X[0]?.length ?? 0;
  const usable: number[] = [];
  for (let f = 0; f < nFeatures; f++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const i of idx) {
      const v = X[i][f];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (hi - lo > 1e-12) usable.push(f);
  }
  if (!usable.length) return { leaf: true, size: idx.length };

  const feature = usable[Math.floor(rand() * usable.length)];
  let lo = Infinity;
  let hi = -Infinity;
  for (const i of idx) {
    const v = X[i][feature];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const split = lo + rand() * (hi - lo);

  const left: number[] = [];
  const right: number[] = [];
  for (const i of idx) (X[i][feature] < split ? left : right).push(i);
  if (!left.length || !right.length) return { leaf: true, size: idx.length };

  return {
    leaf: false,
    feature,
    split,
    left: buildITree(X, left, depth + 1, limit, rand),
    right: buildITree(X, right, depth + 1, limit, rand),
  };
}

function pathLength(node: INode, row: number[], depth = 0): number {
  let n = node;
  let d = depth;
  while (!n.leaf) {
    n = row[n.feature] < n.split ? n.left : n.right;
    d++;
  }
  return d + cFactor(n.size);
}

export function trainIsolationForest(
  X: number[][],
  featureNames: string[],
  options: Partial<IsolationOptions> = {},
): TrainedIsolationForest {
  const opts = { ...DEFAULT_ISOLATION_OPTIONS, ...options };
  const rand = rng(opts.seed);
  const n = X.length;
  const sampleSize = Math.max(2, Math.min(opts.sampleSize, n));
  const limit = Math.ceil(Math.log2(Math.max(2, sampleSize)));
  const trees: INode[] = [];

  for (let t = 0; t < opts.trees; t++) {
    const sample: number[] = new Array(sampleSize);
    for (let i = 0; i < sampleSize; i++) sample[i] = Math.floor(rand() * n);
    trees.push(buildITree(X, sample, 0, limit, rand));
  }

  return { trees, featureNames, heightLimit: limit, sampleSize, options: opts };
}

/** Returns a 0..1 anomaly score; higher means more unusual. */
export function anomalyScore(forest: TrainedIsolationForest, row: number[]) {
  let total = 0;
  for (const t of forest.trees) total += pathLength(t, row);
  const avg = total / forest.trees.length;
  const c = cFactor(forest.sampleSize) || 1;
  return Math.pow(2, -avg / c);
}

export function anomalyScores(forest: TrainedIsolationForest, X: number[][]) {
  return X.map((r) => anomalyScore(forest, r));
}

/** Score above which a record is labelled unusual, given the contamination rate. */
export function scoreThreshold(scores: number[], contamination: number) {
  if (!scores.length) return 1;
  const sorted = [...scores].sort((a, b) => b - a);
  const k = Math.max(1, Math.floor(sorted.length * contamination)) - 1;
  return sorted[Math.min(k, sorted.length - 1)];
}
