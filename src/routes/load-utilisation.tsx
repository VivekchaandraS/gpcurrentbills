import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, HorizontalBars } from "@/components/charts";
import { ServiceTable } from "@/components/service-table";
import { useFilters } from "@/lib/filter-store";
import { groupBy, num, topN } from "@/lib/analytics";

export const Route = createFileRoute("/load-utilisation")({
  head: () => ({
    meta: [
      { title: "Load Utilisation Efficiency — GP Electricity" },
      { name: "description", content: "Units consumed per kW of connected load across Mandals and Gram Panchayats." },
      { property: "og:title", content: "Load Utilisation Efficiency" },
      { property: "og:description", content: "Efficiency ranking of Gram Panchayat electricity services." },
    ],
  }),
  component: LoadPage,
});

function LoadPage() {
  const { filtered } = useFilters();
  const gps = useMemo(() => groupBy(filtered, "gp").filter((g) => g.load > 0), [filtered]);
  const mandals = useMemo(() => groupBy(filtered, "mandal").filter((m) => m.load > 0), [filtered]);

  return (
    <div className="space-y-5">
      <PageHeader title="Load Utilisation Efficiency" subtitle="Units consumed per kW of sanctioned connected load" />
      <LocationFilter />
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Most Efficient Gram Panchayats" description="Lowest units per kW">
          <HorizontalBars data={[...gps].sort((a, b) => a.unitsPerKw - b.unitsPerKw).slice(0, 12).map((g) => ({ name: g.key, value: Number(g.unitsPerKw.toFixed(1)) }))} valueFormatter={(v) => `${num(v, 1)} kWh/kW`} />
        </ChartCard>
        <ChartCard title="Least Efficient Gram Panchayats" description="Highest units per kW">
          <HorizontalBars data={topN(gps, (g) => g.unitsPerKw, 12).map((g) => ({ name: g.key, value: Number(g.unitsPerKw.toFixed(1)) }))} valueFormatter={(v) => `${num(v, 1)} kWh/kW`} color="var(--chart-4)" />
        </ChartCard>
      </div>
      <ChartCard title="Load Utilisation by Mandal">
        <ColumnBars data={mandals.map((m) => ({ name: m.key, value: Number(m.unitsPerKw.toFixed(1)) }))} keys={[{ key: "value", color: "var(--chart-2)", label: "kWh per kW" }]} />
      </ChartCard>
      <ChartCard title="Service Connections">
        <ServiceTable rows={filtered} exportName="load-utilisation" />
      </ChartCard>
    </div>
  );
}
