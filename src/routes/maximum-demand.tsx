import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, ScatterPlot } from "@/components/charts";
import { ServiceTable } from "@/components/service-table";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { Activity } from "lucide-react";
import { useFilters } from "@/lib/filter-store";
import { aggregate, groupBy, num, topN } from "@/lib/analytics";

export const Route = createFileRoute("/maximum-demand")({
  head: () => ({
    meta: [
      { title: "Maximum Demand Analysis — GP Electricity" },
      { name: "description", content: "Recorded maximum demand versus connected load, utilisation and overloaded services." },
      { property: "og:title", content: "Maximum Demand Analysis" },
      { property: "og:description", content: "RMD by Mandal and GP with demand utilisation classification." },
    ],
  }),
  component: RmdPage,
});

function RmdPage() {
  const { filtered } = useFilters();
  const stats = useMemo(() => aggregate("rmd", filtered), [filtered]);
  const byMandal = useMemo(() => groupBy(filtered, "mandal"), [filtered]);
  const withRmd = filtered.filter((r) => r.rmd > 0);
  const highest = [...withRmd].sort((a, b) => b.rmd - a.rmd)[0];
  const lowest = [...withRmd].sort((a, b) => a.rmd - b.rmd)[0];
  const overloaded = withRmd.filter((r) => r.load > 0 && r.rmd / r.load > 1);
  const under = withRmd.filter((r) => r.load > 0 && r.rmd / r.load < 0.4);

  return (
    <div className="space-y-5">
      <PageHeader title="Maximum Demand Analysis" subtitle="Recorded maximum demand (RMD) against sanctioned connected load" />
      <LocationFilter />
      <KpiGrid>
        <KpiCard index={0} label="Highest RMD" value={`${num(highest?.rmd ?? 0, 2)} kVA`} sub={highest?.gp} icon={Activity} tone="destructive" />
        <KpiCard index={1} label="Average RMD" value={`${stats.avgRmd.toFixed(2)} kVA`} icon={Activity} />
        <KpiCard index={2} label="Lowest RMD" value={`${num(lowest?.rmd ?? 0, 2)} kVA`} sub={lowest?.gp} icon={Activity} tone="success" />
        <KpiCard index={3} label="Overloaded Services" value={num(overloaded.length)} sub="RMD above connected load" icon={Activity} tone="warning" />
        <KpiCard index={4} label="Under-utilised Services" value={num(under.length)} sub="Below 40% of load" icon={Activity} tone="info" />
      </KpiGrid>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Average RMD by Mandal">
          <ColumnBars data={topN(byMandal, (m) => m.avgRmd, 12).map((m) => ({ name: m.key, value: Number(m.avgRmd.toFixed(2)) }))} keys={[{ key: "value", color: "var(--chart-1)", label: "Avg RMD" }]} />
        </ChartCard>
        <ChartCard title="Connected Load vs Maximum Demand" description="Bubble size represents units consumed">
          <ScatterPlot data={withRmd.map((r) => ({ x: r.load, y: r.rmd, z: r.kwh, name: r.scno }))} xLabel="Connected Load (kW)" yLabel="Maximum Demand (kVA)" />
        </ChartCard>
      </div>
      <ChartCard title="Highest Maximum Demand Services">
        <ServiceTable rows={[...withRmd].sort((a, b) => b.rmd - a.rmd).slice(0, 100)} exportName="maximum-demand" />
      </ChartCard>
    </div>
  );
}
