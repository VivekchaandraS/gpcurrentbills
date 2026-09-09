import { MONTHS, type Record as Rec } from "@/lib/data";

/* ------------------------------------------------------------------ */
/* Phase 1 — supervised panel for next-month prediction                */
/* ------------------------------------------------------------------ */

export type TargetKey = "kwh" | "bill";

export const FEATURE_NAMES = [
  "Previous units (kWh)",
  "Previous KVAH",
  "Previous bill",
  "Previous arrears",
  "Previous due",
  "Sanctioned load (kW)",
  "Power factor",
  "Maximum demand",
  "Units per kW",
  "Water Works service",
  "Month index",
  "GP average units",
  "Mandal average units",
];

export interface Sample {
  scno: string;
  name: string;
  gp: string;
  mandal: string;
  subCat: string;
  fromMonth: string;
  toMonth: string;
  x: number[];
  y: number;
}

export interface ForecastCandidate {
  scno: string;
  name: string;
  gp: string;
  mandal: string;
  subCat: string;
  baseMonth: string;
  current: number;
  x: number[];
}

export interface ForecastDataset {
  featureNames: string[];
  train: Sample[];
  test: Sample[];
  candidates: ForecastCandidate[];
  transitions: number;
  splitMode: "chronological" | "by-service";
  note: string;
}

function averages(rows: Rec[], key: "gp" | "mandal") {
  const map = new Map<string, { sum: number; n: number }>();
  for (const r of rows) {
    const k = r[key];
    const e = map.get(k) ?? { sum: 0, n: 0 };
    e.sum += r.kwh;
    e.n += 1;
    map.set(k, e);
  }
  const out = new Map<string, number>();
  map.forEach((v, k) => out.set(k, v.n ? v.sum / v.n : 0));
  return out;
}

function featureRow(r: Rec, monthIndex: number, gpAvg: Map<string, number>, mandalAvg: Map<string, number>) {
  return [
    r.kwh,
    r.kvah,
    r.bill,
    r.arrears,
    r.due,
    r.load,
    r.pf,
    r.rmd,
    r.load > 0 ? r.kwh / r.load : 0,
    r.subCat === "WW" ? 1 : 0,
    monthIndex,
    gpAvg.get(r.gp) ?? 0,
    mandalAvg.get(r.mandal) ?? 0,
  ];
}

export function buildForecastDataset(
  matches: (r: Rec) => boolean,
  target: TargetKey = "kwh",
): ForecastDataset {
  const months = MONTHS.map((m) => ({ meta: m, rows: m.records.filter(matches) }));
  const samplesByTransition: Sample[][] = [];

  for (let i = 0; i < months.length - 1; i++) {
    const from = months[i];
    const to = months[i + 1];
    const gpAvg = averages(from.rows, "gp");
    const mandalAvg = averages(from.rows, "mandal");
    const next = new Map(to.rows.map((r) => [r.scno, r]));
    const block: Sample[] = [];
    for (const r of from.rows) {
      const n = next.get(r.scno);
      if (!n) continue;
      block.push({
        scno: r.scno,
        name: r.name,
        gp: r.gp,
        mandal: r.mandal,
        subCat: r.subCat,
        fromMonth: from.meta.label,
        toMonth: to.meta.label,
        x: featureRow(r, i, gpAvg, mandalAvg),
        y: target === "kwh" ? n.kwh : n.bill,
      });
    }
    samplesByTransition.push(block);
  }

  const latest = months[months.length - 1];
  const gpAvgLatest = averages(latest.rows, "gp");
  const mandalAvgLatest = averages(latest.rows, "mandal");
  const candidates: ForecastCandidate[] = latest.rows.map((r) => ({
    scno: r.scno,
    name: r.name,
    gp: r.gp,
    mandal: r.mandal,
    subCat: r.subCat,
    baseMonth: latest.meta.label,
    current: target === "kwh" ? r.kwh : r.bill,
    x: featureRow(r, months.length - 1, gpAvgLatest, mandalAvgLatest),
  }));

  const transitions = samplesByTransition.length;

  if (transitions >= 2) {
    const test = samplesByTransition[transitions - 1];
    const train = samplesByTransition.slice(0, transitions - 1).flat();
    return {
      featureNames: FEATURE_NAMES,
      train,
      test,
      candidates,
      transitions,
      splitMode: "chronological",
      note: `Trained on ${transitions - 1} earlier month transition${transitions - 1 > 1 ? "s" : ""}; the most recent transition is held out for testing.`,
    };
  }

  const only = samplesByTransition[0] ?? [];
  const train: Sample[] = [];
  const test: Sample[] = [];
  only.forEach((s, i) => (i % 4 === 3 ? test : train).push(s));
  return {
    featureNames: FEATURE_NAMES,
    train,
    test,
    candidates,
    transitions,
    splitMode: "by-service",
    note:
      "Only one month transition is available, so a chronological split is not possible yet — 75% of services train the model and 25% are held out. Accuracy will improve once earlier months are loaded.",
  };
}

/** Naive baseline: next month equals this month. */
export function baselinePredictions(samples: Sample[], target: TargetKey) {
  const col = target === "kwh" ? 0 : 2;
  return samples.map((s) => s.x[col]);
}

/* ------------------------------------------------------------------ */
/* Phase 2 — unsupervised feature matrix for anomaly detection         */
/* ------------------------------------------------------------------ */

export const ANOMALY_FEATURES = [
  "Units (kWh)",
  "KVAH",
  "Sanctioned load",
  "Power factor",
  "Maximum demand",
  "Current bill",
  "Arrears",
  "Units per kW",
];

export function buildAnomalyMatrix(rows: Rec[]) {
  const raw = rows.map((r) => [
    Math.log1p(Math.max(0, r.kwh)),
    Math.log1p(Math.max(0, r.kvah)),
    Math.log1p(Math.max(0, r.load)),
    r.pf,
    Math.log1p(Math.max(0, r.rmd)),
    Math.log1p(Math.max(0, r.bill)),
    Math.log1p(Math.max(0, r.arrears)),
    Math.log1p(r.load > 0 ? Math.max(0, r.kwh / r.load) : 0),
  ]);

  const cols = ANOMALY_FEATURES.length;
  const means = new Array(cols).fill(0);
  const sds = new Array(cols).fill(0);
  for (let c = 0; c < cols; c++) {
    for (const r of raw) means[c] += r[c];
    means[c] /= raw.length || 1;
    for (const r of raw) sds[c] += (r[c] - means[c]) ** 2;
    sds[c] = Math.sqrt(sds[c] / (raw.length || 1)) || 1;
  }

  return raw.map((r) => r.map((v, c) => (v - means[c]) / sds[c]));
}
