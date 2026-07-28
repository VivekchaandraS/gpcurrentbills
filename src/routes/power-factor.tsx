import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, GaugeChart, ScatterPlot } from "@/components/charts";
import { ServiceTable } from "@/components/service-table";
import { Card } from "@/components/ui/card";
import { useFilters } from "@/lib/filter-store";
import { aggregate, groupBy, num } from "@/lib/analytics";

export const Route = createFileRoute("/power-factor")({
  head: () => ({
    meta: [
      { title: "Power Factor Analysis — GP Electricity" },
      { name: "description", content: "Power factor distribution by Mandal, GP and service type with corrective recommendations." },
      { property: "og:title", content: "Power Factor Analysis" },
      { property: "og:description", content: "Identify low power factor services and recommended power quality actions." },
    ],
  }),
  component: PfPage,
});

function PfPage() {
  const { filtered } = useFilters();
  const metered = useMemo(() => filtered.filter((r) => r.pf > 0), [filtered]);
  const stats = useMemo(() => aggregate("pf", filtered), [filtered]);
  const byMandal = useMemo(() => groupBy(metered, "mandal"), [metered]);

  const low = metered.filter((r) => r.pf < 0.8);
  const mid = metered.filter((r) => r.pf >= 0.8 && r.pf <= 0.9);
  const good = metered.filter((r) => r.pf > 0.95);

  return (
    <div className="space-y-5">
      <PageHeader title="Power Factor Analysis" subtitle="Power quality across all metered Gram Panchayat services" />
      <LocationFilter />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="glass-card p-4">
          <GaugeChart value={stats.avgPf} label="Average Power Factor" />
        </Card>
        <ChartCard title="Power Factor Bands" description={`${num(metered.length)} metered services`}>
          <ColumnBars
            data={[
              { name: "Below 0.80", value: low.length },
              { name: "0.80 – 0.90", value: mid.length },
              { name: "0.90 – 0.95", value: metered.filter((r) => r.pf > 0.9 && r.pf <= 0.95).length },
              { name: "Above 0.95", value: good.length },
            ]}
            keys={[{ key: "value", color: "var(--chart-3)", label: "Services" }]}
            height={240}
          />
        </ChartCard>
        <ChartCard title="Average PF by Mandal">
          <ColumnBars
            data={byMandal.map((m) => ({ name: m.key, value: Number(m.avgPf.toFixed(2)) }))}
            keys={[{ key: "value", color: "var(--chart-2)", label: "Avg PF" }]}
            height={240}
          />
        </ChartCard>
      </div>

      <ChartCard title="Power Factor vs Consumption" description="Bubble size represents connected load">
        <ScatterPlot
          data={metered.map((r) => ({ x: r.kwh, y: r.pf, z: r.load, name: r.scno }))}
          xLabel="Units (kWh)"
          yLabel="Power Factor"
        />
      </ChartCard>

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">Recommended Power Quality Actions</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Install / re-rate capacitor banks at {low.length} services operating below 0.80 power factor.</li>
          <li>Schedule motor and pump maintenance for water works with sustained low power factor.</li>
          <li>Perform phase balancing on three-phase services showing demand imbalance.</li>
          <li>Optimise operational hours and load scheduling to reduce reactive power draw.</li>
        </ul>
      </Card>

      <ChartCard title="Lowest Power Factor Services" description="Priority list for corrective action">
        <ServiceTable rows={[...metered].sort((a, b) => a.pf - b.pf).slice(0, 100)} exportName="low-power-factor" />
      </ChartCard>
    </div>
  );
}
