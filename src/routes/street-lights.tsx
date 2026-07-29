import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, Gauge, IndianRupee, Lightbulb, Receipt, Wallet, Zap } from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, HorizontalBars, ScatterPlot } from "@/components/charts";
import { ServiceTable } from "@/components/service-table";
import { Card } from "@/components/ui/card";
import { useFilters } from "@/lib/filter-store";
import { aggregate, compactInr, compactNum, groupBy, num, topN } from "@/lib/analytics";

export const Route = createFileRoute("/street-lights")({
  head: () => ({
    meta: [
      { title: "Street Lights Analysis — GP Electricity" },
      {
        name: "description",
        content: "Street lighting electricity consumption, burning-hour efficiency and cost analysis across Gram Panchayats.",
      },
      { property: "og:title", content: "Street Lights Analysis" },
      { property: "og:description", content: "Street light load, consumption efficiency and LED retrofit opportunities." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StreetLightsPage,
});

function StreetLightsPage() {
  const { filtered, setFilter } = useFilters();
  const rows = useMemo(() => filtered.filter((r) => r.subCat === "SL"), [filtered]);
  const stats = useMemo(() => aggregate("sl", rows), [rows]);
  const byMandal = useMemo(() => groupBy(rows, "mandal"), [rows]);
  const byGp = useMemo(() => groupBy(rows, "gp"), [rows]);
  const costPerUnit = stats.kwh > 0 ? stats.bill / stats.kwh : 0;
  // Approximate burning hours assuming a 30-day month at full connected load.
  const burnHours = stats.load > 0 ? stats.kwh / stats.load / 30 : 0;
  const highBurn = rows.filter((r) => r.load > 0 && r.kwh / r.load / 30 > 12);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Street Lights Analysis"
        subtitle="Street lighting consumption, burning hours and energy saving opportunities"
      />
      <LocationFilter />

      <KpiGrid>
        <KpiCard index={0} label="Street Light Services" value={num(stats.services)} icon={Lightbulb} tone="warning" />
        <KpiCard index={1} label="Units Consumed" value={`${compactNum(stats.kwh)} kWh`} icon={Zap} />
        <KpiCard index={2} label="Connected Load" value={`${num(stats.load, 1)} kW`} icon={Activity} />
        <KpiCard index={3} label="Current Bill" value={compactInr(stats.bill)} icon={Receipt} tone="info" />
        <KpiCard index={4} label="Outstanding Due" value={compactInr(stats.due)} icon={Wallet} tone="destructive" />
        <KpiCard index={5} label="Arrears" value={compactInr(stats.arrears)} icon={IndianRupee} tone="warning" />
        <KpiCard index={6} label="Estimated Burning Hours / Day" value={burnHours.toFixed(1)} icon={Gauge} tone={burnHours > 12 ? "destructive" : "success"} />
        <KpiCard index={7} label="Average Cost / Unit" value={`₹${costPerUnit.toFixed(2)}`} icon={Receipt} />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Street Light Consumption by Mandal" description="Click a bar to drill in">
          <HorizontalBars
            data={topN(byMandal, (m) => m.kwh, 15).map((m) => ({ name: m.key, value: Math.round(m.kwh) }))}
            valueFormatter={compactNum}
            height={360}
            color="var(--chart-3)"
            onSelect={(name) => setFilter({ mandal: name })}
          />
        </ChartCard>
        <ChartCard title="Units per kW by Gram Panchayat" description="High values suggest extended burning hours">
          <ColumnBars
            data={topN(byGp, (g) => g.unitsPerKw, 15).map((g) => ({ name: g.key, value: Number(g.unitsPerKw.toFixed(1)) }))}
            keys={[{ key: "value", color: "var(--chart-5)", label: "Units / kW" }]}
            height={360}
            onSelect={(name) => setFilter({ gp: name })}
          />
        </ChartCard>
      </div>

      <ChartCard title="Connected Load vs Consumption" description="Outliers above the trend indicate excess burning hours">
        <ScatterPlot
          data={rows.map((r) => ({ x: r.load, y: r.kwh, z: r.bill, name: r.scno }))}
          xLabel="Connected Load (kW)"
          yLabel="Units (kWh)"
          yFormatter={compactNum}
        />
      </ChartCard>

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">Energy Saving Opportunities</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            {num(highBurn.length)} street light services show an estimated burning time above 12 hours per day — install or
            repair automatic timers and photocell switches.
          </li>
          <li>Retrofit conventional luminaires with LED fittings to reduce consumption by an estimated 40–60%.</li>
          <li>Audit unmetered or stuck meters to ensure billing reflects the actual connected lighting load.</li>
          <li>
            Current street lighting bill is {compactInr(stats.bill)}; a 40% LED-driven reduction would save around{" "}
            {compactInr(stats.bill * 0.4)} per month.
          </li>
        </ul>
      </Card>

      <ChartCard title="Street Light Service Connections">
        <ServiceTable rows={rows} exportName="street-light-services" />
      </ChartCard>
    </div>
  );
}
