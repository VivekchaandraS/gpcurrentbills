export interface RegressionMetrics {
  mae: number;
  rmse: number;
  r2: number;
  mape: number;
  n: number;
}

export function regressionMetrics(actual: number[], predicted: number[]): RegressionMetrics {
  const n = Math.min(actual.length, predicted.length);
  if (!n) return { mae: 0, rmse: 0, r2: 0, mape: 0, n: 0 };

  let absSum = 0;
  let sqSum = 0;
  let apeSum = 0;
  let apeCount = 0;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += actual[i];
  mean /= n;

  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const e = actual[i] - predicted[i];
    absSum += Math.abs(e);
    sqSum += e * e;
    ssTot += (actual[i] - mean) ** 2;
    if (Math.abs(actual[i]) > 1) {
      apeSum += Math.abs(e / actual[i]);
      apeCount++;
    }
  }

  return {
    mae: absSum / n,
    rmse: Math.sqrt(sqSum / n),
    r2: ssTot > 0 ? 1 - sqSum / ssTot : 0,
    mape: apeCount ? (apeSum / apeCount) * 100 : 0,
    n,
  };
}
