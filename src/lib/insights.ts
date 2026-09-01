import { type Record } from "./data";
import {
  aggregate,
  buildRiskContext,
  compactInr,
  compactNum,
  compareServices,
  delta,
  groupBy,
  inr,
  num,
  peerAnalysis,
  serviceRisk,
  type Aggregate,
} from "./analytics";

export interface Insight {
  title: string;
  detail: string;
  tone: "info" | "success" | "warning" | "destructive";
}

function best(rows: Record[], fn: (r: Record) => number): Record | undefined {
  if (!rows.length) return undefined;
  return rows.reduce((a, b) => (fn(b) > fn(a) ? b : a));
}

export function buildInsights(rows: Record[], prevRows: Record[] = [], prevLabel = "") {
  const stats = aggregate("scope", rows);
  const prevStats = prevRows.length ? aggregate("scope", prevRows) : null;
  const trend = prevStats
    ? {
        kwh: delta(prevStats.kwh, stats.kwh),
        bill: delta(prevStats.bill, stats.bill),
        arrears: delta(prevStats.arrears, stats.arrears),
        due: delta(prevStats.due, stats.due),
      }
    : null;
  const serviceTrends = prevRows.length ? compareServices(prevRows, rows) : [];
  const spikes = serviceTrends.filter((s) => s.prev && s.curr && s.prev.kwh > 0 && s.kwh.pct > 50);
  const duesUp = serviceTrends.filter((s) => s.prev && s.curr && s.due.change > 0);
  const wentZero = serviceTrends.filter((s) => s.prev && s.curr && s.prev.kwh > 0 && s.curr.kwh === 0);
  const byGp = groupBy(rows, "gp");
  const byMandal = groupBy(rows, "mandal");
  const ctx = buildRiskContext(rows);

  const maxUnits = best(rows, (r) => r.kwh);
  const maxBill = best(rows, (r) => r.bill);
  const maxDue = best(rows, (r) => r.due);
  const maxArrears = best(rows, (r) => r.arrears);
  const maxLoad = best(rows, (r) => r.load);
  const maxRmd = best(rows, (r) => r.rmd);
  const lowestPf = rows.filter((r) => r.pf > 0).sort((a, b) => a.pf - b.pf)[0];

  const sortAgg = (list: Aggregate[], fn: (a: Aggregate) => number) => [...list].sort((a, b) => fn(b) - fn(a));
  const topGpUnits = sortAgg(byGp, (g) => g.kwh)[0];
  const topGpDue = sortAgg(byGp, (g) => g.due)[0];
  const topGpArrears = sortAgg(byGp, (g) => g.arrears)[0];
  const riskiestGp = sortAgg(byGp, (g) => g.riskScore)[0];
  const riskiestMandal = sortAgg(byMandal, (m) => m.riskScore)[0];
  const efficientGp = [...byGp].filter((g) => g.load > 0).sort((a, b) => a.unitsPerKw - b.unitsPerKw)[0];
  const inefficientGp = [...byGp].filter((g) => g.load > 0).sort((a, b) => b.unitsPerKw - a.unitsPerKw)[0];

  const peers = peerAnalysis(rows);
  const inspection = peers.filter((p) => p.flag === "Inspection Recommended" || p.flag === "Very High");
  const criticalServices = rows
    .map((r) => ({ r, risk: serviceRisk(r, ctx) }))
    .filter((x) => x.risk.band === "Critical" || x.risk.band === "High");

  const insights: Insight[] = [
    maxUnits && {
      title: "Highest electricity consumer",
      detail: `${maxUnits.name} (${maxUnits.scno}) at ${maxUnits.gp}, ${maxUnits.mandal} Mandal consumed ${num(maxUnits.kwh)} kWh this month.`,
      tone: "destructive" as const,
    },
    topGpDue && {
      title: "Highest outstanding due",
      detail: `${topGpDue.key} carries ${inr(topGpDue.due)} of outstanding due across ${topGpDue.services} service connections.`,
      tone: "destructive" as const,
    },
    topGpArrears && {
      title: "Highest arrears burden",
      detail: `${topGpArrears.key} has accumulated arrears of ${inr(topGpArrears.arrears)} which requires immediate reconciliation.`,
      tone: "warning" as const,
    },
    riskiestGp && {
      title: "Highest risk Gram Panchayat",
      detail: `${riskiestGp.key} scores ${riskiestGp.riskScore}/100 on the AI risk index driven by consumption, dues and power quality.`,
      tone: "destructive" as const,
    },
    riskiestMandal && {
      title: "Highest risk Mandal",
      detail: `${riskiestMandal.key} Mandal scores ${riskiestMandal.riskScore}/100 and should be prioritised for review.`,
      tone: "warning" as const,
    },
    lowestPf && {
      title: "Lowest power factor service",
      detail: `${lowestPf.name} (${lowestPf.scno}) at ${lowestPf.gp} records a power factor of ${lowestPf.pf.toFixed(2)}. Capacitor bank installation and motor maintenance are recommended.`,
      tone: "warning" as const,
    },
    maxRmd && {
      title: "Highest maximum demand",
      detail: `${maxRmd.name} (${maxRmd.scno}) recorded ${maxRmd.rmd.toFixed(2)} kVA against a connected load of ${maxRmd.load} kW.`,
      tone: "info" as const,
    },
    efficientGp && {
      title: "Most efficient Gram Panchayat",
      detail: `${efficientGp.key} operates at ${efficientGp.unitsPerKw.toFixed(1)} units per kW of connected load — the leanest in the current scope.`,
      tone: "success" as const,
    },
    inefficientGp && {
      title: "Least efficient Gram Panchayat",
      detail: `${inefficientGp.key} operates at ${inefficientGp.unitsPerKw.toFixed(1)} units per kW — review pump hours and street light timers.`,
      tone: "warning" as const,
    },
    {
      title: "Possible inspection candidates",
      detail: `${inspection.length} service connections consume significantly more electricity than comparable services of the same connected load, service type and tariff. Field verification is recommended.`,
      tone: "destructive" as const,
    },
    trend && {
      title: `Consumption vs ${prevLabel || "last month"}`,
      detail: `Units moved ${trend.kwh.change >= 0 ? "up" : "down"} by ${compactNum(Math.abs(trend.kwh.change))} kWh (${Math.abs(trend.kwh.pct).toFixed(1)}%), with billing ${trend.bill.change >= 0 ? "rising" : "falling"} to ${compactInr(stats.bill)}.`,
      tone: (trend.kwh.change > 0 ? "warning" : "success") as Insight["tone"],
    },
    trend && {
      title: `Outstanding dues vs ${prevLabel || "last month"}`,
      detail: `Total dues ${trend.due.change >= 0 ? "increased" : "reduced"} by ${compactInr(Math.abs(trend.due.change))} (${Math.abs(trend.due.pct).toFixed(1)}%), and arrears ${trend.arrears.change >= 0 ? "grew" : "eased"} by ${compactInr(Math.abs(trend.arrears.change))}. ${num(duesUp.length)} services carry a higher due than last month.`,
      tone: (trend.due.change > 0 ? "destructive" : "success") as Insight["tone"],
    },
    spikes.length
      ? {
          title: "Month-on-month consumption spikes",
          detail: `${num(spikes.length)} service connections consumed over 50% more than last month; ${num(wentZero.length)} meters that recorded units last month reported zero this month — verify meter health and readings.`,
          tone: "destructive" as const,
        }
      : null,
  ].filter(Boolean) as Insight[];

  const narrative = [
    `For the current selection, ${num(stats.services)} Gram Panchayat electricity service connections across ${num(stats.gpCount)} Gram Panchayats and ${num(stats.mandalCount)} Mandals consumed ${compactNum(stats.kwh)} kWh, generating a current bill of ${compactInr(stats.bill)}.`,
    `Total outstanding liability stands at ${compactInr(stats.due)}, of which ${compactInr(stats.arrears)} is carried-forward arrears — an average of ${compactInr(stats.avgBill)} per service connection.`,
    topGpUnits
      ? `${topGpUnits.key} is the largest consuming Gram Panchayat with ${compactNum(topGpUnits.kwh)} kWh, while ${riskiestGp?.key} carries the highest composite risk score of ${riskiestGp?.riskScore}/100.`
      : "",
    `Average power factor across metered services is ${stats.avgPf.toFixed(2)}; ${criticalServices.length} service connections fall in the High or Critical AI risk bands, and ${inspection.length} services show consumption well above their peer group and merit physical inspection.`,
    trend
      ? `Against ${prevLabel || "the previous month"}, consumption ${trend.kwh.change >= 0 ? "rose" : "fell"} ${Math.abs(trend.kwh.pct).toFixed(1)}% and outstanding dues ${trend.due.change >= 0 ? "rose" : "fell"} ${Math.abs(trend.due.pct).toFixed(1)}% to ${compactInr(stats.due)}. ${num(spikes.length)} services more than 50% above their own last-month consumption and ${num(wentZero.length)} stopped recording units altogether.`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    stats,
    prevStats,
    trend,
    spikes,
    duesUp,
    wentZero,
    insights,
    narrative,
    maxUnits,
    maxBill,
    maxDue,
    maxArrears,
    maxLoad,
    maxRmd,
    lowestPf,
    topGpUnits,
    topGpDue,
    topGpArrears,
    riskiestGp,
    riskiestMandal,
    efficientGp,
    inefficientGp,
    inspection,
    criticalServices,
  };
}
