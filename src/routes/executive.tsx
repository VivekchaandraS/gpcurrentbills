import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, Gauge, IndianRupee, Receipt, TrendingDown, TrendingUp, Wallet, Zap } from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, HeatGrid } from "@/components/charts";
import { useFilters } from "@/lib/filter-store";
import { aggregate, compactInr, compactNum, groupBy, inr, num, topN } from "@/lib/analytics";
import { buildInsights } from "@/lib/insights";
import { Card } from "@/components/ui/card";

export const Route = createFileRoute("/executive")({
  head: () => ({
    meta: [
      { title: "Executive Summary — GP Electricity Analytics" },
      { name: "description", content: "Executive-level summary of Gram Panchayat electricity performance, expenditure and liabilities." },
      { property: "og:title", content: "Executive Summary — GP Electricity Analytics" },
      { property: "og:description", content: "Executive dashboard of consumption, billing, dues and power quality." },
    ],
  }),
  component: ExecutivePage,
});

function ExecutivePage() {
  const { filtered } = useFilters();
  const stats = useMemo(() => aggregate("all", filtered), [filtered]);
  const byMandal = useMemo(() => groupBy(filtered, "mandal"), [filtered]);
  const insights = useMemo(() => buildInsights(filtered), [filtered]);

  const sorted = useMemo(() => [...filtered].sort((a, b) => b.kwh - a.kwh), [filtered]);
  const highest = sorted[0];
  const lowest = sorted.filter((r) => r.kwh > 0).at(-1);

  return (
    <div className="space-y-5">
      <PageHeader title="Executive Summary" subtitle="Board-level view of Gram Panchayat electricity performance" />
      <LocationFilter />

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">Automated Executive Narrative</h2>
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{insights.narrative}</p>
      </Card>

      <KpiGrid>
        <KpiCard index={0} label="Total Units" value={`${compactNum(stats.kwh)} kWh`} icon={Zap} />
        <KpiCard index={1} label="Total Bill" value={compactInr(stats.bill)} sub={inr(stats.bill)} icon={Receipt} tone="info" />
        <KpiCard index={2} label="Total Due" value={compactInr(stats.due)} icon={Wallet} tone="destructive" />
        <KpiCard index={3} label="Total Arrears" value={compactInr(stats.arrears)} icon={IndianRupee} tone="warning" />
        <KpiCard index={4} label="Average Bill" value={compactInr(stats.avgBill)} icon={Receipt} />
        <KpiCard index={5} label="Average Units" value={`${num(stats.avgKwh)} kWh`} icon={Zap} />
        <KpiCard index={6} label="Average Power Factor" value={stats.avgPf.toFixed(2)} icon={Gauge} tone={stats.avgPf >= 0.9 ? "success" : "warning"} />
        <KpiCard index={7} label="Average Maximum Demand" value={`${stats.avgRmd.toFixed(2)} kVA`} icon={Activity} />
        <KpiCard index={8} label="Average Connected Load" value={`${stats.avgLoad.toFixed(2)} kW`} icon={Zap} />
        <KpiCard index={9} label="Highest Consumer" value={highest ? `${compactNum(highest.kwh)} kWh` : "—"} sub={highest ? `${highest.name} · ${highest.gp}` : ""} icon={TrendingUp} tone="destructive" />
        <KpiCard index={10} label="Lowest Consumer" value={lowest ? `${num(lowest.kwh)} kWh` : "—"} sub={lowest ? `${lowest.name} · ${lowest.gp}` : ""} icon={TrendingDown} tone="success" />
        <KpiCard index={11} label="Highest Bill" value={compactInr(insights.maxBill?.bill ?? 0)} sub={insights.maxBill?.gp} icon={Receipt} tone="info" />
        <KpiCard index={12} label="Highest Due" value={compactInr(insights.maxDue?.due ?? 0)} sub={insights.maxDue?.gp} icon={Wallet} tone="destructive" />
        <KpiCard index={13} label="Highest Arrears" value={compactInr(insights.maxArrears?.arrears ?? 0)} sub={insights.maxArrears?.gp} icon={IndianRupee} tone="warning" />
        <KpiCard index={14} label="Highest Load" value={`${num(insights.maxLoad?.load ?? 0, 1)} kW`} sub={insights.maxLoad?.gp} icon={Zap} />
        <KpiCard index={15} label="Highest Maximum Demand" value={`${num(insights.maxRmd?.rmd ?? 0, 2)} kVA`} sub={insights.maxRmd?.gp} icon={Activity} tone="destructive" />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Mandal Financial Overview" description="Bill vs Due vs Arrears">
          <ColumnBars
            data={byMandal.map((m) => ({
              name: m.key,
              bill: Math.round(m.bill),
              due: Math.round(m.due),
              arrears: Math.round(m.arrears),
            }))}
            valueFormatter={compactInr}
            keys={[
              { key: "bill", color: "var(--chart-1)", label: "Current Bill" },
              { key: "due", color: "var(--chart-4)", label: "Due" },
              { key: "arrears", color: "var(--chart-3)", label: "Arrears" },
            ]}
          />
        </ChartCard>
        <ChartCard title="Consumption Heatmap by Mandal" description="Darker means higher units">
          <HeatGrid data={topN(byMandal, (m) => m.kwh, 16).map((m) => ({ name: m.key, value: Math.round(m.kwh) }))} formatter={(v) => `${compactNum(v)} kWh`} />
        </ChartCard>
      </div>
    </div>
  );
}
