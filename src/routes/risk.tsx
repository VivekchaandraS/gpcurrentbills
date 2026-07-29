import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useNavigate } from "@tanstack/react-router";
import { AlertTriangle, ShieldAlert, ShieldCheck, Siren } from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, HeatGrid, HorizontalBars } from "@/components/charts";
import { DataTable, type Column } from "@/components/data-table";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useFilters } from "@/lib/filter-store";
import {
  buildRiskContext,
  compactInr,
  compactNum,
  groupBy,
  num,
  riskBand,
  serviceRisk,
  topN,
  type RiskBand,
} from "@/lib/analytics";
import { serviceTypeLabel, type Record as Rec } from "@/lib/data";

export const Route = createFileRoute("/risk")({
  head: () => ({
    meta: [
      { title: "AI Risk Ranking — GP Electricity" },
      {
        name: "description",
        content:
          "AI-scored risk ranking of Gram Panchayat electricity services based on consumption, dues, arrears and power quality.",
      },
      { property: "og:title", content: "AI Risk Ranking" },
      { property: "og:description", content: "Composite 0-100 risk scores for services, GPs and Mandals." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RiskPage,
});

const bandBadge: { [k in RiskBand]: string } = {
  Low: "bg-success/15 text-success",
  Medium: "bg-info/15 text-info",
  High: "bg-warning/20 text-warning",
  Critical: "bg-destructive/15 text-destructive",
};

interface Scored {
  record: Rec;
  score: number;
  band: RiskBand;
  reasons: string[];
}

function RiskPage() {
  const { filtered, setFilter } = useFilters();
  const navigate = useNavigate();
  const ctx = useMemo(() => buildRiskContext(filtered), [filtered]);
  const scored: Scored[] = useMemo(
    () =>
      filtered
        .map((r) => {
          const risk = serviceRisk(r, ctx);
          return { record: r, score: risk.score, band: risk.band, reasons: risk.reasons };
        })
        .sort((a, b) => b.score - a.score),
    [filtered, ctx],
  );

  const byMandal = useMemo(() => groupBy(filtered, "mandal"), [filtered]);
  const byGp = useMemo(() => groupBy(filtered, "gp"), [filtered]);

  const counts = (b: RiskBand) => scored.filter((s) => s.band === b).length;
  const avgScore = scored.length ? scored.reduce((a, s) => a + s.score, 0) / scored.length : 0;

  const columns: Column<Scored>[] = [
    {
      key: "score",
      header: "Risk",
      align: "right",
      value: (s) => s.score,
      render: (s) => <Badge className={`border-0 ${bandBadge[s.band]}`}>{s.score} · {s.band}</Badge>,
    },
    { key: "scno", header: "SC Number", value: (s) => s.record.scno },
    { key: "name", header: "Service", value: (s) => s.record.name },
    { key: "type", header: "Type", value: (s) => serviceTypeLabel(s.record.subCat) },
    { key: "gp", header: "Gram Panchayat", value: (s) => s.record.gp },
    { key: "mandal", header: "Mandal", value: (s) => s.record.mandal },
    { key: "kwh", header: "Units", align: "right", value: (s) => s.record.kwh, render: (s) => num(s.record.kwh) },
    { key: "due", header: "Due", align: "right", value: (s) => s.record.due, render: (s) => compactInr(s.record.due) },
    { key: "reasons", header: "Primary Risk Drivers", value: (s) => s.reasons.join("; ") || "No major risk drivers" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI Risk Ranking"
        subtitle="Composite 0–100 risk index combining consumption, financial exposure, demand and power quality"
      />
      <LocationFilter />

      <KpiGrid>
        <KpiCard index={0} label="Critical Risk Services" value={num(counts("Critical"))} icon={Siren} tone="destructive" />
        <KpiCard index={1} label="High Risk Services" value={num(counts("High"))} icon={ShieldAlert} tone="warning" />
        <KpiCard index={2} label="Medium Risk Services" value={num(counts("Medium"))} icon={AlertTriangle} tone="info" />
        <KpiCard index={3} label="Low Risk Services" value={num(counts("Low"))} icon={ShieldCheck} tone="success" />
        <KpiCard
          index={4}
          label="Average Risk Score"
          value={`${avgScore.toFixed(1)}/100`}
          sub={riskBand(Math.round(avgScore))}
          icon={ShieldAlert}
          tone={avgScore > 50 ? "destructive" : "info"}
        />
        <KpiCard index={5} label="Services Assessed" value={num(scored.length)} icon={ShieldCheck} />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Risk Band Distribution">
          <ColumnBars
            data={(["Low", "Medium", "High", "Critical"] as RiskBand[]).map((b) => ({ name: b, value: counts(b) }))}
            keys={[{ key: "value", color: "var(--chart-4)", label: "Services" }]}
            height={300}
          />
        </ChartCard>
        <ChartCard title="Mandal Risk Index" description="Click a bar to drill into the Mandal">
          <HorizontalBars
            data={topN(byMandal, (m) => m.riskScore, 15).map((m) => ({ name: m.key, value: m.riskScore }))}
            height={300}
            color="var(--chart-5)"
            onSelect={(name) => setFilter({ mandal: name })}
          />
        </ChartCard>
      </div>

      <ChartCard title="Gram Panchayat Risk Heat Map" description="Darker cells indicate higher composite risk">
        <HeatGrid
          data={topN(byGp, (g) => g.riskScore, 24).map((g) => ({ name: g.key, value: g.riskScore }))}
          formatter={(v) => `${v}/100`}
        />
      </ChartCard>

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">How the risk score is computed</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Each service connection is scored against the 95th percentile of its peer population on seven weighted
          dimensions — electricity consumption (18), outstanding due (18), accumulated arrears (16), current bill (14),
          units per kW of connected load (14), recorded maximum demand (12) and connected load (8). Additional penalties
          apply for a power factor below 0.85 and for zero recorded units where billing was still raised. Scores are
          normalised to 0–100 and banded as Low (≤25), Medium (≤50), High (≤75) and Critical (&gt;75). Total exposure in
          the High and Critical bands is{" "}
          {compactInr(scored.filter((s) => s.score > 50).reduce((a, s) => a + s.record.due, 0))} across{" "}
          {compactNum(scored.filter((s) => s.score > 50).reduce((a, s) => a + s.record.kwh, 0))} kWh.
        </p>
      </Card>

      <ChartCard title="Ranked Service Risk Register" description="Click a row to open the full service profile">
        <DataTable
          rows={scored}
          columns={columns}
          exportName="risk-ranking"
          pageSize={15}
          onRowClick={(s) => navigate({ to: "/service/$scno", params: { scno: s.record.scno } })}
        />
      </ChartCard>
    </div>
  );
}
