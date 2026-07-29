import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, Droplets, Gauge, IndianRupee, Receipt, Wallet, Zap } from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, HorizontalBars, ScatterPlot } from "@/components/charts";
import { ServiceTable } from "@/components/service-table";
import { Card } from "@/components/ui/card";
import { useFilters } from "@/lib/filter-store";
import { aggregate, compactInr, compactNum, groupBy, num, topN } from "@/lib/analytics";

export const Route = createFileRoute("/water-works")({
  head: () => ({
    meta: [
      { title: "Water Works Analysis — GP Electricity" },
      {
        name: "description",
        content: "Electricity consumption, pumping efficiency and cost analysis for Gram Panchayat water works services.",
      },
      { property: "og:title", content: "Water Works Analysis" },
      { property: "og:description", content: "Pump load, units per kW and cost profile for rural water supply services." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WaterWorksPage,
});

function WaterWorksPage() {
  const { filtered, setFilter } = useFilters();
  const rows = useMemo(() => filtered.filter((r) => r.subCat === "WW"), [filtered]);
  const stats = useMemo(() => aggregate("ww", rows), [rows]);
  const byMandal = useMemo(() => groupBy(rows, "mandal"), [rows]);
  const byGp = useMemo(() => groupBy(rows, "gp"), [rows]);
  const costPerUnit = stats.kwh > 0 ? stats.bill / stats.kwh : 0;
  const lowPf = rows.filter((r) => r.pf > 0 && r.pf < 0.85);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Water Works Analysis"
        subtitle="Drinking water pumping infrastructure — consumption, efficiency and cost"
      />
      <LocationFilter />

      <KpiGrid>
        <KpiCard index={0} label="Water Works Services" value={num(stats.services)} icon={Droplets} tone="info" />
        <KpiCard index={1} label="Units Consumed" value={`${compactNum(stats.kwh)} kWh`} icon={Zap} />
        <KpiCard index={2} label="Connected Pump Load" value={`${num(stats.load, 1)} kW`} icon={Activity} />
        <KpiCard index={3} label="Current Bill" value={compactInr(stats.bill)} icon={Receipt} tone="info" />
        <KpiCard index={4} label="Outstanding Due" value={compactInr(stats.due)} icon={Wallet} tone="destructive" />
        <KpiCard index={5} label="Arrears" value={compactInr(stats.arrears)} icon={IndianRupee} tone="warning" />
        <KpiCard index={6} label="Units per kW" value={num(stats.unitsPerKw, 1)} icon={Gauge} />
        <KpiCard index={7} label="Average Cost / Unit" value={`₹${costPerUnit.toFixed(2)}`} icon={Receipt} tone="warning" />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Water Works Consumption by Mandal" description="Click a bar to drill in">
          <HorizontalBars
            data={topN(byMandal, (m) => m.kwh, 15).map((m) => ({ name: m.key, value: Math.round(m.kwh) }))}
            valueFormatter={compactNum}
            height={360}
            color="var(--chart-2)"
            onSelect={(name) => setFilter({ mandal: name })}
          />
        </ChartCard>
        <ChartCard title="Pumping Efficiency by Gram Panchayat" description="Units consumed per kW of connected pump load">
          <ColumnBars
            data={topN(byGp, (g) => g.unitsPerKw, 15).map((g) => ({ name: g.key, value: Number(g.unitsPerKw.toFixed(1)) }))}
            keys={[{ key: "value", color: "var(--chart-4)", label: "Units / kW" }]}
            height={360}
            onSelect={(name) => setFilter({ gp: name })}
          />
        </ChartCard>
      </div>

      <ChartCard title="Pump Load vs Consumption" description="Bubble size represents recorded maximum demand">
        <ScatterPlot
          data={rows.map((r) => ({ x: r.load, y: r.kwh, z: r.rmd, name: r.scno }))}
          xLabel="Connected Load (kW)"
          yLabel="Units (kWh)"
          yFormatter={compactNum}
        />
      </ChartCard>

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">Water Works Efficiency Observations</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            {num(stats.services)} pumping services draw {compactNum(stats.kwh)} kWh at an average of{" "}
            {num(stats.unitsPerKw, 1)} units per kW of connected load.
          </li>
          <li>{lowPf.length} pumping services operate below 0.85 power factor — motor rewinding or capacitor correction is advised.</li>
          <li>Average cost of pumped supply is ₹{costPerUnit.toFixed(2)} per unit; consider solar pumping at the highest consuming sites.</li>
          <li>Verify overhead tank level controllers to eliminate overflow-driven pump running hours.</li>
        </ul>
      </Card>

      <ChartCard title="Water Works Service Connections">
        <ServiceTable rows={rows} exportName="water-works-services" />
      </ChartCard>
    </div>
  );
}
