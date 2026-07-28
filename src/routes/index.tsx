import { useMemo } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Activity,
  Building2,
  Droplets,
  Gauge,
  IndianRupee,
  Lightbulb,
  MapPinned,
  Receipt,
  ShieldAlert,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, DonutChart, HorizontalBars, TreemapChart } from "@/components/charts";
import { useFilters } from "@/lib/filter-store";
import { aggregate, compactInr, compactNum, groupBy, inr, num, topN } from "@/lib/analytics";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "GP Electricity Dashboard — Telangana Panchayat Raj" },
      {
        name: "description",
        content:
          "Live KPI dashboard of Gram Panchayat electricity consumption, billing, dues, arrears and risk across mandals.",
      },
      { property: "og:title", content: "GP Electricity Dashboard — Telangana Panchayat Raj" },
      {
        property: "og:description",
        content: "Live KPI dashboard of Gram Panchayat electricity consumption, billing, dues, arrears and risk across mandals.",
      },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const { filtered, filters, setFilter } = useFilters();
  const navigate = useNavigate();

  const stats = useMemo(() => aggregate("all", filtered), [filtered]);
  const byMandal = useMemo(() => groupBy(filtered, "mandal"), [filtered]);
  const byGp = useMemo(() => groupBy(filtered, "gp"), [filtered]);

  const highest = useMemo(() => {
    const pick = (fn: (r: (typeof filtered)[number]) => number) =>
      filtered.reduce((best, r) => (fn(r) > fn(best) ? r : best), filtered[0]);
    if (!filtered.length) return null;
    return {
      units: pick((r) => r.kwh),
      bill: pick((r) => r.bill),
      due: pick((r) => r.due),
      arrears: pick((r) => r.arrears),
      load: pick((r) => r.load),
      rmd: pick((r) => r.rmd),
    };
  }, [filtered]);

  const scope = filters.gp ?? (filters.mandal ? `${filters.mandal} Mandal` : filters.division ?? "Nizamabad District");

  return (
    <div className="space-y-5">
      <section className="gradient-hero relative overflow-hidden rounded-2xl p-6 text-white shadow-[var(--shadow-elevated)]">
        <div className="relative z-10 max-w-3xl">
          <Badge className="mb-3 bg-white/15 text-white hover:bg-white/20">
            Telangana Panchayat Raj · Electricity Intelligence
          </Badge>
          <h1 className="font-display text-2xl font-bold sm:text-4xl">Gram Panchayat Electricity Analytics</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/80">
            Decision-support intelligence for {scope} — consumption, financial liability, power quality and AI risk
            ranking across {num(stats.services)} service connections.
          </p>
        </div>
      </section>

      <LocationFilter />

      <PageHeader title="Key Performance Indicators" subtitle={`Scope: ${scope}`} />

      <KpiGrid>
        <KpiCard index={0} label="Total Consumption" value={`${compactNum(stats.kwh)} kWh`} sub="Units billed this month" icon={Zap} to="/consumers" />
        <KpiCard index={1} label="Total Current Bill" value={compactInr(stats.bill)} sub={inr(stats.bill)} icon={Receipt} tone="info" to="/financial" />
        <KpiCard index={2} label="Total Due" value={compactInr(stats.due)} sub="Outstanding liability" icon={Wallet} tone="destructive" to="/financial" />
        <KpiCard index={3} label="Total Arrears" value={compactInr(stats.arrears)} sub="Carried forward" icon={IndianRupee} tone="warning" to="/financial" />
        <KpiCard index={4} label="Service Connections" value={num(stats.services)} sub={`${stats.waterWorks} WW · ${stats.streetLights} SL`} icon={Activity} to="/consumers" />
        <KpiCard index={5} label="Gram Panchayats" value={num(stats.gpCount)} sub="In current scope" icon={Building2} to="/gram-panchayat" />
        <KpiCard index={6} label="Mandals" value={num(stats.mandalCount)} sub="In current scope" icon={MapPinned} to="/mandals" />
        <KpiCard index={7} label="Average Bill" value={compactInr(stats.avgBill)} sub="Per service connection" icon={Receipt} tone="info" />
        <KpiCard index={8} label="Average Units" value={`${num(stats.avgKwh)} kWh`} sub="Per service connection" icon={Zap} />
        <KpiCard index={9} label="Average Power Factor" value={stats.avgPf.toFixed(2)} sub="Metered services only" icon={Gauge} tone={stats.avgPf >= 0.9 ? "success" : "warning"} to="/power-factor" />
        <KpiCard index={10} label="Highest Consumer" value={highest ? `${compactNum(highest.units.kwh)} kWh` : "—"} sub={highest?.units.gp} icon={TrendingUp} onClick={() => highest && navigate({ to: "/service/$scno", params: { scno: highest.units.scno } })} />
        <KpiCard index={11} label="Highest Bill" value={highest ? compactInr(highest.bill.bill) : "—"} sub={highest?.bill.gp} icon={Receipt} tone="info" onClick={() => highest && navigate({ to: "/service/$scno", params: { scno: highest.bill.scno } })} />
        <KpiCard index={12} label="Highest Due" value={highest ? compactInr(highest.due.due) : "—"} sub={highest?.due.gp} icon={Wallet} tone="destructive" onClick={() => highest && navigate({ to: "/service/$scno", params: { scno: highest.due.scno } })} />
        <KpiCard index={13} label="Highest Arrears" value={highest ? compactInr(highest.arrears.arrears) : "—"} sub={highest?.arrears.gp} icon={IndianRupee} tone="warning" onClick={() => highest && navigate({ to: "/service/$scno", params: { scno: highest.arrears.scno } })} />
        <KpiCard index={14} label="Highest Connected Load" value={highest ? `${num(highest.load.load, 1)} kW` : "—"} sub={highest?.load.gp} icon={Zap} onClick={() => highest && navigate({ to: "/load-utilisation" })} />
        <KpiCard index={15} label="Highest Maximum Demand" value={highest ? `${num(highest.rmd.rmd, 2)} kVA` : "—"} sub={highest?.rmd.gp} icon={ShieldAlert} tone="destructive" to="/maximum-demand" />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Consumption by Mandal" description="Click a bar to drill into the Mandal">
          <ColumnBars
            data={topN(byMandal, (m) => m.kwh, 12).map((m) => ({ name: m.key, value: Math.round(m.kwh) }))}
            valueFormatter={compactNum}
            onSelect={(name) => {
              setFilter({ mandal: name });
              navigate({ to: "/mandals" });
            }}
          />
        </ChartCard>
        <ChartCard title="Outstanding Due by Mandal" description="Financial liability distribution">
          <ColumnBars
            data={topN(byMandal, (m) => m.due, 12).map((m) => ({ name: m.key, value: Math.round(m.due) }))}
            valueFormatter={compactInr}
            keys={[{ key: "value", color: "var(--chart-4)", label: "Due" }]}
            onSelect={(name) => {
              setFilter({ mandal: name });
              navigate({ to: "/financial" });
            }}
          />
        </ChartCard>
        <ChartCard title="Top 10 Gram Panchayats by Units" description="Highest electricity consumers">
          <HorizontalBars
            data={topN(byGp, (g) => g.kwh, 10).map((g) => ({ name: g.key, value: Math.round(g.kwh) }))}
            valueFormatter={compactNum}
            onSelect={(name) => {
              setFilter({ gp: name });
              navigate({ to: "/gram-panchayat" });
            }}
          />
        </ChartCard>
        <ChartCard title="Expenditure Split by Category" description="Water Works vs Street Lights">
          <DonutChart
            data={[
              { name: "Water Works", value: Math.round(filtered.filter((r) => r.subCat === "WW").reduce((a, r) => a + r.bill, 0)) },
              { name: "Street Lights", value: Math.round(filtered.filter((r) => r.subCat === "SL").reduce((a, r) => a + r.bill, 0)) },
            ]}
            valueFormatter={compactInr}
          />
        </ChartCard>
        <ChartCard title="Arrears Treemap by Gram Panchayat" description="Size represents accumulated arrears" className="lg:col-span-2">
          <TreemapChart data={topN(byGp, (g) => g.arrears, 40).map((g) => ({ name: g.key, size: Math.round(g.arrears) }))} height={340} />
        </ChartCard>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Water Works Services" value={num(stats.waterWorks)} sub={compactInr(filtered.filter((r) => r.subCat === "WW").reduce((a, r) => a + r.bill, 0))} icon={Droplets} tone="info" to="/water-works" />
        <KpiCard label="Street Light Services" value={num(stats.streetLights)} sub={compactInr(filtered.filter((r) => r.subCat === "SL").reduce((a, r) => a + r.bill, 0))} icon={Lightbulb} tone="warning" to="/street-lights" />
        <KpiCard label="Average Maximum Demand" value={`${stats.avgRmd.toFixed(2)} kVA`} sub="Metered services" icon={Activity} to="/maximum-demand" />
        <KpiCard label="Units per kW" value={num(stats.unitsPerKw, 1)} sub="Load utilisation index" icon={Zap} tone="success" to="/load-utilisation" />
      </div>
    </div>
  );
}
