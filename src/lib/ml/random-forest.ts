/**
 * Random Forest regression, implemented from scratch in TypeScript.
 *
 * Bagged CART regression trees with a random feature subset at every split
 * (the standard Breiman formulation). Variance reduction is used as the split
 * criterion, which is equivalent to minimising squared error.
 */

export interface ForestOptions {
  trees: number;
  maxDepth: number;
  minSamplesLeaf: number;
  featureFraction: number;
  /** number of candidate thresholds evaluated per feature */
  thresholds: number;
  seed: number;
}

export const DEFAULT_FOREST_OPTIONS: ForestOptions = {
  trees: 60,
  maxDepth: 12,
  minSamplesLeaf: 4,
  featureFraction: 0.7,
  thresholds: 12,
  seed: 42,
};

type Node =
  | { leaf: true; value: number; n: number }
  | { leaf: false; feature: number; threshold: number; left: Node; right: Node };

export interface TrainedForest {
  trees: Node[];
  featureNames: string[];
  importance: number[];
  options: ForestOptions;
}

/** Deterministic PRNG (mulberry32) so every run reproduces the same forest. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mean(values: number[], idx: number[]) {
  let s = 0;
  for (const i of idx) s += values[i];
  return idx.length ? s / idx.length : 0;
}

function sse(values: number[], idx: number[]) {
  const m = mean(values, idx);
  let s = 0;
  for (const i of idx) {
    const d = values[i] - m;
    s += d * d;
  }
  return s;
}

function buildTree(
  X: number[][],
  y: number[],
  idx: number[],
  depth: number,
  opts: ForestOptions,
  rand: () => number,
  importance: number[],
): Node {
  const nFeatures = X[0]?.length ?? 0;
  if (depth >= opts.maxDepth || idx.length < opts.minSamplesLeaf * 2) {
    return { leaf: true, value: mean(y, idx), n: idx.length };
  }

  const parentSse = sse(y, idx);
  if (parentSse <= 1e-9) return { leaf: true, value: mean(y, idx), n: idx.length };

  const k = Math.max(1, Math.round(nFeatures * opts.featureFraction));
  const pool = Array.from({ length: nFeatures }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const candidates = pool.slice(0, k);

  let best: { feature: number; threshold: number; gain: number; left: number[]; right: number[] } | null = null;

  for (const f of candidates) {
    const values = idx.map((i) => X[i][f]).sort((a, b) => a - b);
    const lo = values[0];
    const hi = values[values.length - 1];
    if (hi - lo <= 1e-12) continue;

    const cuts: number[] = [];
    const steps = Math.min(opts.thresholds, values.length - 1);
    for (let s = 1; s <= steps; s++) {
      const q = values[Math.floor((values.length * s) / (steps + 1))];
      if (q > lo && q < hi && !cuts.includes(q)) cuts.push(q);
    }
    if (!cuts.length) continue;

    for (const t of cuts) {
      const left: number[] = [];
      const right: number[] = [];
      for (const i of idx) (X[i][f] <= t ? left : right).push(i);
      if (left.length < opts.minSamplesLeaf || right.length < opts.minSamplesLeaf) continue;
      const gain = parentSse - (sse(y, left) + sse(y, right));
      if (gain > 0 && (!best || gain > best.gain)) best = { feature: f, threshold: t, gain, left, right };
    }
  }

  if (!best) return { leaf: true, value: mean(y, idx), n: idx.length };

  importance[best.feature] += best.gain;
  return {
    leaf: false,
    feature: best.feature,
    threshold: best.threshold,
    left: buildTree(X, y, best.left, depth + 1, opts, rand, importance),
    right: buildTree(X, y, best.right, depth + 1, opts, rand, importance),
  };
}

function predictTree(node: Node, row: number[]): number {
  let n = node;
  while (!n.leaf) n = row[n.feature] <= n.threshold ? n.left : n.right;
  return n.value;
}

export function trainForest(
  X: number[][],
  y: number[],
  featureNames: string[],
  options: Partial<ForestOptions> = {},
): TrainedForest {
  const opts = { ...DEFAULT_FOREST_OPTIONS, ...options };
  const rand = rng(opts.seed);
  const importance = new Array(featureNames.length).fill(0);
  const trees: Node[] = [];
  const n = X.length;

  for (let t = 0; t < opts.trees; t++) {
    const bag: number[] = new Array(n);
    for (let i = 0; i < n; i++) bag[i] = Math.floor(rand() * n);
    trees.push(buildTree(X, y, bag, 0, opts, rand, importance));
  }

  const total = importance.reduce((a, b) => a + b, 0) || 1;
  return { trees, featureNames, importance: importance.map((v) => v / total), options: opts };
}

export function forestPredict(forest: TrainedForest, row: number[]) {
  let s = 0;
  for (const t of forest.trees) s += predictTree(t, row);
  return s / forest.trees.length;
}

export function forestPredictAll(forest: TrainedForest, X: number[][]) {
  return X.map((r) => forestPredict(forest, r));
}
