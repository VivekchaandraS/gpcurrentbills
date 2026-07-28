import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { HorizontalBars, TreemapChart } from "@/components/charts";
import { ServiceTable } from "@/components/service-table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFilters } from "@/lib/filter-store";
import { compactInr, compactNum, groupBy, topN } from "@/lib/analytics";

export const Route = createFileRoute("/consumers")({
  head: () => ({
    meta: [
      { title: "Highest Electricity Consumers — GP Analytics" },
      { name: "description", content: "Top Gram Panchayats and service connections by units, bill, due and arrears." },
      { property: "og:title", content: "Highest Electricity Consumers" },
      { property: "og:description", content: "Leaderboards of the largest electricity consumers and defaulters." },
    ],
  }),
  component: ConsumersPage,
});

function ConsumersPage() {
  const { filtered } = useFilters();
  const gps = useMemo(() => groupBy(filtered, "gp"), [filtered]);

  const metrics = [
    { key: "kwh", label: "Units", fmt: compactNum, get: (g: (typeof gps)[number]) => g.kwh },
    { key: "bill", label: "Bill", fmt: compactInr, get: (g: (typeof gps)[number]) => g.bill },
    { key: "due", label: "Due", fmt: compactInr, get: (g: (typeof gps)[number]) => g.due },
    { key: "arrears", label: "Arrears", fmt: compactInr, get: (g: (typeof gps)[number]) => g.arrears },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Highest Electricity Consumers" subtitle="Leaderboards across Gram Panchayats and service connections" />
      <LocationFilter />

      <Tabs defaultValue="kwh">
        <TabsList>
          {metrics.map((m) => (
            <TabsTrigger key={m.key} value={m.key}>
              By {m.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {metrics.map((m) => (
          <TabsContent key={m.key} value={m.key} className="mt-4 grid gap-4 lg:grid-cols-2">
            <ChartCard title={`Top 10 Gram Panchayats by ${m.label}`}>
              <HorizontalBars data={topN(gps, m.get, 10).map((g) => ({ name: g.key, value: Math.round(m.get(g)) }))} valueFormatter={m.fmt} />
            </ChartCard>
            <ChartCard title={`Distribution of ${m.label}`}>
              <TreemapChart data={topN(gps, m.get, 30).map((g) => ({ name: g.key, size: Math.round(m.get(g)) }))} />
            </ChartCard>
          </TabsContent>
        ))}
      </Tabs>

      <ChartCard title="All Service Connections" description="Sort any column to build custom leaderboards">
        <ServiceTable rows={filtered} exportName="highest-consumers" />
      </ChartCard>
    </div>
  );
}
