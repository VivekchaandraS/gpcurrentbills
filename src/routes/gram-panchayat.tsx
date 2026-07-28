import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, Droplets, Gauge, IndianRupee, Lightbulb, Receipt, Wallet, Zap } from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { HorizontalBars } from "@/components/charts";
import { ServiceTable } from "@/components/service-table";
import { Card } from "@/components/ui/card";
import { useFilters } from "@/lib/filter-store";
import { aggregate, compactInr, compactNum, groupBy, num, topN } from "@/lib/analytics";

export const Route = createFileRoute("/gram-panchayat")({
  head: () => ({
    meta: [
      { title: "Gram Panchayat Scorecard — GP Electricity" },
      { name: "description", content: "Gram Panchayat electricity scorecard with health score, consumption, dues and top consumers." },
      { property: "og:title", content: "Gram Panchayat Scorecard" },
      { property: "og:description", content: "Per-GP electricity profile, health score and service connections." },
    ],
  }),
  component: GpPage,
});

function GpPage() {
  const { filtered, filters, setFilter } = useFilters();
  const gps = useMemo(() => groupBy(filtered, "gp"), [filtered]);
  const stats = useMemo(() => aggregate("gp", filtered), [filtered]);
  const selected = filters.gp;
  const health = Math.max(0, 100 - (gps.find((g) => g.key === selected)?.riskScore ?? stats.riskScore));

  return (
    <div className="space-y-5">
      <PageHeader
        title={selected ? `${selected} Gram Panchayat` : "Gram Panchayat Dashboard"}
        subtitle={selected ? "Complete electricity scorecard for the selected Gram Panchayat" : "Select a Gram Panchayat to open its scorecard"}
      />
      <LocationFilter />

      {selected ? (
        <Card className="glass-card p-5">
          <h2 className="font-display text-lg font-semibold">Automated GP Summary</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {selected} operates {num(stats.services)} electricity service connections ({stats.waterWorks} water works and{" "}
            {stats.streetLights} street lights) with a total connected load of {num(stats.load, 1)} kW. Consumption for
            the month is {compactNum(stats.kwh)} kWh, generating a current bill of {compactInr(stats.bill)} against an
            outstanding liability of {compactInr(stats.due)} including {compactInr(stats.arrears)} of arrears. Average
            power factor is {stats.avgPf.toFixed(2)} and the overall GP health score is {health}/100.
          </p>
        </Card>
      ) : null}

      <KpiGrid>
        <KpiCard index={0} label="Total Units" value={`${compactNum(stats.kwh)} kWh`} icon={Zap} />
        <KpiCard index={1} label="Current Bill" value={compactInr(stats.bill)} icon={Receipt} tone="info" />
        <KpiCard index={2} label="Due Amount" value={compactInr(stats.due)} icon={Wallet} tone="destructive" />
        <KpiCard index={3} label="Arrears" value={compactInr(stats.arrears)} icon={IndianRupee} tone="warning" />
        <KpiCard index={4} label="Average Power Factor" value={stats.avgPf.toFixed(2)} icon={Gauge} tone={stats.avgPf >= 0.9 ? "success" : "warning"} />
        <KpiCard index={5} label="Connected Load" value={`${num(stats.load, 1)} kW`} icon={Zap} />
        <KpiCard index={6} label="Maximum Demand (avg)" value={`${stats.avgRmd.toFixed(2)} kVA`} icon={Activity} />
        <KpiCard index={7} label="Service Connections" value={num(stats.services)} icon={Activity} />
        <KpiCard index={8} label="Water Works" value={num(stats.waterWorks)} icon={Droplets} tone="info" />
        <KpiCard index={9} label="Street Lights" value={num(stats.streetLights)} icon={Lightbulb} tone="warning" />
        <KpiCard index={10} label="Average Bill" value={compactInr(stats.avgBill)} icon={Receipt} />
        <KpiCard index={11} label="GP Health Score" value={`${health}/100`} icon={Gauge} tone={health > 60 ? "success" : "destructive"} />
      </KpiGrid>

      {!selected ? (
        <ChartCard title="Top Gram Panchayats by Consumption" description="Click a bar to open the GP scorecard">
          <HorizontalBars
            data={topN(gps, (g) => g.kwh, 15).map((g) => ({ name: g.key, value: Math.round(g.kwh) }))}
            valueFormatter={compactNum}
            height={420}
            onSelect={(name) => setFilter({ gp: name })}
          />
        </ChartCard>
      ) : null}

      <ChartCard title="Service Connections" description="Click a row to open the full service profile">
        <ServiceTable rows={filtered} exportName={selected ? `${selected}-services` : "gp-services"} />
      </ChartCard>
    </div>
  );
}
