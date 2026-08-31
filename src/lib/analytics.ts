import { type Record } from "./data";

export const sum = (rows: Record[], key: keyof Record) =>
  rows.reduce((a, r) => a + (Number(r[key]) || 0), 0);

export const avg = (rows: Record[], key: keyof Record) => (rows.length ? sum(rows, key) / rows.length : 0);

export const avgNonZero = (rows: Record[], key: keyof Record) => {
  const v = rows.filter((r) => Number(r[key]) > 0);
  return v.length ? sum(v, key) / v.length : 0;
};

export interface Aggregate {
  key: string;
  rows: Record[];
  services: number;
  gpCount: number;
  mandalCount: number;
  kwh: number;
  kvah: number;
  bill: number;
  arrears: number;
  due: number;
  load: number;
  rmd: number;
  avgBill: number;
  avgKwh: number;
  avgPf: number;
  avgRmd: number;
  avgLoad: number;
  waterWorks: number;
  streetLights: number;
  unitsPerKw: number;
  riskScore: number;
}

export function aggregate(key: string, rows: Record[]): Aggregate {
  const load = sum(rows, "load");
  const kwh = sum(rows, "kwh");
  return {
    key,
    rows,
    services: rows.length,
    gpCount: new Set(rows.map((r) => r.gp)).size,
    mandalCount: new Set(rows.map((r) => r.mandal)).size,
    kwh,
    kvah: sum(rows, "kvah"),
    bill: sum(rows, "bill"),
    arrears: sum(rows, "arrears"),
    due: sum(rows, "due"),
    load,
    rmd: sum(rows, "rmd"),
    avgBill: avg(rows, "bill"),
    avgKwh: avg(rows, "kwh"),
    avgPf: avgNonZero(rows, "pf"),
    avgRmd: avgNonZero(rows, "rmd"),
    avgLoad: avg(rows, "load"),
    waterWorks: rows.filter((r) => r.subCat === "WW").length,
    streetLights: rows.filter((r) => r.subCat === "SL").length,
    unitsPerKw: load > 0 ? kwh / load : 0,
    riskScore: 0,
  };
}

export function groupBy(rows: Record[], key: keyof Record): Aggregate[] {
  const map = new Map<string, Record[]>();
  for (const r of rows) {
    const k = String(r[key]);
    const list = map.get(k);
    if (list) list.push(r);
    else map.set(k, [r]);
  }
  const aggs = Array.from(map, ([k, v]) => aggregate(k, v));
  const withRisk = aggs.map((a) => ({ ...a, riskScore: groupRiskScore(a, aggs) }));
  return withRisk;
}

/* ---------------- Risk scoring ---------------- */

function scale(value: number, max: number) {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(1, value / max));
}

export interface RiskResult {
  score: number;
  band: RiskBand;
  reasons: string[];
}

export type RiskBand = "Low" | "Medium" | "High" | "Critical";

export function riskBand(score: number): RiskBand {
  if (score <= 25) return "Low";
  if (score <= 50) return "Medium";
  if (score <= 75) return "High";
  return "Critical";
}

export const RISK_COLORS: { [k in RiskBand]: string } = {
  Low: "text-success",
  Medium: "text-info",
  High: "text-warning",
  Critical: "text-destructive",
};

export interface RiskContext {
  maxKwh: number;
  maxBill: number;
  maxDue: number;
  maxArrears: number;
  maxRmd: number;
  maxLoad: number;
  maxUnitsPerKw: number;
}

export function buildRiskContext(rows: Record[]): RiskContext {
  const p = (key: keyof Record) => percentile(rows.map((r) => Number(r[key]) || 0), 0.95) || 1;
  const upk = rows.map((r) => (r.load > 0 ? r.kwh / r.load : 0));
  return {
    maxKwh: p("kwh"),
    maxBill: p("bill"),
    maxDue: p("due"),
    maxArrears: p("arrears"),
    maxRmd: p("rmd"),
    maxLoad: p("load"),
    maxUnitsPerKw: percentile(upk, 0.95) || 1,
  };
}

export function serviceRisk(r: Record, ctx: RiskContext): RiskResult {
  const reasons: string[] = [];
  const unitsPerKw = r.load > 0 ? r.kwh / r.load : 0;
  let score = 0;
  const add = (weight: number, value: number, reason: string, trigger = 0.6) => {
    score += weight * value;
    if (value >= trigger) reasons.push(reason);
  };
  add(18, scale(r.kwh, ctx.maxKwh), "Very high electricity consumption");
  add(14, scale(r.bill, ctx.maxBill), "High current bill");
  add(18, scale(r.due, ctx.maxDue), "High outstanding due");
  add(16, scale(r.arrears, ctx.maxArrears), "High accumulated arrears");
  add(12, scale(r.rmd, ctx.maxRmd), "High maximum demand");
  add(8, scale(r.load, ctx.maxLoad), "High connected load");
  add(14, scale(unitsPerKw, ctx.maxUnitsPerKw), "High units per kW of connected load");
  if (r.pf > 0 && r.pf < 0.85) {
    score += 10;
    reasons.push(`Low power factor (${r.pf.toFixed(2)})`);
  }
  if (r.kwh === 0 && r.bill > 0) {
    score += 6;
    reasons.push("Zero recorded units with billing raised");
  }
  const final = Math.round(Math.max(0, Math.min(100, score)));
  return { score: final, band: riskBand(final), reasons };
}

function groupRiskScore(a: Aggregate, all: Aggregate[]): number {
  const max = (fn: (x: Aggregate) => number) => Math.max(...all.map(fn), 1);
  let score = 0;
  score += 22 * scale(a.due, max((x) => x.due));
  score += 20 * scale(a.arrears, max((x) => x.arrears));
  score += 16 * scale(a.kwh, max((x) => x.kwh));
  score += 14 * scale(a.bill, max((x) => x.bill));
  score += 12 * scale(a.unitsPerKw, max((x) => x.unitsPerKw));
  score += 10 * scale(a.rmd, max((x) => x.rmd));
  if (a.avgPf > 0 && a.avgPf < 0.85) score += 8;
  return Math.round(Math.max(0, Math.min(100, score)));
}

export function percentile(values: number[], q: number) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return 0;
  const pos = (v.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return v[base + 1] !== undefined ? v[base] + rest * (v[base + 1] - v[base]) : v[base];
}

export function median(values: number[]) {
  return percentile(values, 0.5);
}

/* ---------------- Peer comparison ---------------- */

export type PeerFlag = "Normal" | "Slightly High" | "High" | "Very High" | "Inspection Recommended";

export const PEER_FLAG_META: { [k in PeerFlag]: { dot: string; badge: string } } = {
  Normal: { dot: "🟢", badge: "bg-success/15 text-success" },
  "Slightly High": { dot: "🟡", badge: "bg-warning/20 text-warning" },
  High: { dot: "🟠", badge: "bg-warning/25 text-warning" },
  "Very High": { dot: "🔴", badge: "bg-destructive/15 text-destructive" },
  "Inspection Recommended": { dot: "⚫", badge: "bg-foreground/10 text-foreground" },
};

export interface PeerRow {
  record: Record;
  peerKey: string;
  peerCount: number;
  peerMedianKwh: number;
  deviation: number;
  flag: PeerFlag;
  recommendation: string;
}

export function peerAnalysis(rows: Record[]): PeerRow[] {
  const groups = new Map<string, Record[]>();
  for (const r of rows) {
    const k = `${r.load} kW · ${r.subCat} · CAT-${r.cat}`;
    const list = groups.get(k);
    if (list) list.push(r);
    else groups.set(k, [r]);
  }
  const out: PeerRow[] = [];
  for (const [k, peers] of groups) {
    if (peers.length < 3) continue;
    const med = median(peers.map((p) => p.kwh));
    if (med <= 0) continue;
    for (const r of peers) {
      const deviation = ((r.kwh - med) / med) * 100;
      let flag: PeerFlag = "Normal";
      if (deviation > 250) flag = "Inspection Recommended";
      else if (deviation > 150) flag = "Very High";
      else if (deviation > 75) flag = "High";
      else if (deviation > 30) flag = "Slightly High";
      out.push({
        record: r,
        peerKey: k,
        peerCount: peers.length,
        peerMedianKwh: med,
        deviation,
        flag,
        recommendation:
          flag === "Normal"
            ? "Consumption is in line with comparable services. No action required."
            : `This ${r.subCat === "WW" ? "Water Works" : "Street Light"} service consumes ${deviation.toFixed(0)}% more electricity than similar ${r.load} kW services in the same category. Physical inspection is recommended to verify pump/luminaire efficiency, leakage, wiring condition or operational hours.`,
      });
    }
  }
  return out.sort((a, b) => b.deviation - a.deviation);
}

/* ---------------- Formatting ---------------- */

export const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    Number.isFinite(n) ? n : 0,
  );

export const compactInr = (n: number) => {
  const v = Math.abs(n);
  if (v >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
  if (v >= 1e3) return `₹${(n / 1e3).toFixed(1)} K`;
  return inr(n);
};

export const num = (n: number, digits = 0) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: digits }).format(Number.isFinite(n) ? n : 0);

export const compactNum = (n: number) => {
  const v = Math.abs(n);
  if (v >= 1e7) return `${(n / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `${(n / 1e5).toFixed(2)} L`;
  if (v >= 1e3) return `${(n / 1e3).toFixed(1)} K`;
  return num(n);
};

export const pct = (n: number, digits = 1) => `${(Number.isFinite(n) ? n : 0).toFixed(digits)}%`;

export function topN<T>(items: T[], fn: (x: T) => number, n = 10) {
  return [...items].sort((a, b) => fn(b) - fn(a)).slice(0, n);
}

export function csvEscape(v: unknown) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const csv = [headers.map(csvEscape).join(","), ...rows.map((r) => r.map(csvEscape).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/* ---------------- Month-on-month comparison ---------------- */

export interface Delta {
  prev: number;
  curr: number;
  change: number;
  pct: number;
}

export function delta(prev: number, curr: number): Delta {
  const change = curr - prev;
  return { prev, curr, change, pct: prev > 0 ? (change / prev) * 100 : curr > 0 ? 100 : 0 };
}

export function formatDelta(d: Delta, format: (n: number) => string) {
  const sign = d.change > 0 ? "+" : d.change < 0 ? "−" : "";
  return `${sign}${format(Math.abs(d.change))} (${sign}${Math.abs(d.pct).toFixed(1)}%)`;
}

export interface CompareRow {
  key: string;
  prev: Aggregate | null;
  curr: Aggregate | null;
  kwh: Delta;
  bill: Delta;
  arrears: Delta;
  due: Delta;
  services: Delta;
}

export function compareGroups(prevRows: Record[], currRows: Record[], key: keyof Record): CompareRow[] {
  const p = new Map(groupBy(prevRows, key).map((a) => [a.key, a]));
  const c = new Map(groupBy(currRows, key).map((a) => [a.key, a]));
  const keys = Array.from(new Set([...p.keys(), ...c.keys()])).sort();
  return keys.map((k) => {
    const prev = p.get(k) ?? null;
    const curr = c.get(k) ?? null;
    const v = (a: Aggregate | null, f: (x: Aggregate) => number) => (a ? f(a) : 0);
    return {
      key: k,
      prev,
      curr,
      kwh: delta(v(prev, (x) => x.kwh), v(curr, (x) => x.kwh)),
      bill: delta(v(prev, (x) => x.bill), v(curr, (x) => x.bill)),
      arrears: delta(v(prev, (x) => x.arrears), v(curr, (x) => x.arrears)),
      due: delta(v(prev, (x) => x.due), v(curr, (x) => x.due)),
      services: delta(v(prev, (x) => x.services), v(curr, (x) => x.services)),
    };
  });
}

export interface ServiceCompare {
  scno: string;
  name: string;
  gp: string;
  mandal: string;
  subCat: string;
  prev: Record | null;
  curr: Record | null;
  kwh: Delta;
  bill: Delta;
  arrears: Delta;
  due: Delta;
  status: "Both months" | "New this month" | "Missing this month";
}

export function compareServices(prevRows: Record[], currRows: Record[]): ServiceCompare[] {
  const p = new Map(prevRows.map((r) => [r.scno, r]));
  const c = new Map(currRows.map((r) => [r.scno, r]));
  const keys = Array.from(new Set([...p.keys(), ...c.keys()]));
  return keys.map((k) => {
    const prev = p.get(k) ?? null;
    const curr = c.get(k) ?? null;
    const ref = (curr ?? prev)!;
    const v = (r: Record | null, f: (x: Record) => number) => (r ? f(r) : 0);
    return {
      scno: k,
      name: ref.name,
      gp: ref.gp,
      mandal: ref.mandal,
      subCat: ref.subCat,
      prev,
      curr,
      kwh: delta(v(prev, (x) => x.kwh), v(curr, (x) => x.kwh)),
      bill: delta(v(prev, (x) => x.bill), v(curr, (x) => x.bill)),
      arrears: delta(v(prev, (x) => x.arrears), v(curr, (x) => x.arrears)),
      due: delta(v(prev, (x) => x.due), v(curr, (x) => x.due)),
      status: prev && curr ? "Both months" : curr ? "New this month" : "Missing this month",
    };
  });
}

export function trendRisk(prev: Record | null, curr: Record) {
  const reasons: string[] = [];
  let extra = 0;
  if (prev) {
    if (prev.kwh > 0 && curr.kwh > prev.kwh * 1.5) {
      extra += 8;
      reasons.push(`Consumption rose ${(((curr.kwh - prev.kwh) / prev.kwh) * 100).toFixed(0)}% vs last month`);
    }
    if (prev.due > 0 && curr.due > prev.due * 1.2) {
      extra += 6;
      reasons.push(`Outstanding due grew ${(((curr.due - prev.due) / prev.due) * 100).toFixed(0)}% vs last month`);
    }
    if (prev.kwh > 0 && curr.kwh === 0) {
      extra += 5;
      reasons.push("Meter recorded zero units after consumption last month");
    }
  }
  return { extra, reasons };
}
