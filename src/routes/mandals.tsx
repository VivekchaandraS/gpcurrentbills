import { useMemo } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, HeatGrid } from "@/components/charts";
import { DataTable, type Column } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { useFilters } from "@/lib/filter-store";
import { compactInr, compactNum, groupBy, num, topN, type Aggregate } from "@/lib/analytics";

export const Route = createFileRoute("/mandals")({
  head: () => ({
    meta: [
      { title: "Mandal Performance Dashboard — GP Electricity" },
      { name: "description", content: "Mandal-wise electricity consumption, billing, dues, power factor and risk ranking." },
      { property: "og:title", content: "Mandal Performance Dashboard" },
      { property: "og:description", content: "Compare Mandals on units, bill, due, arrears, power factor and AI risk." },
    ],
  }),
  component: MandalPage,
});

function MandalPage() {
  const { filtered, setFilter } = useFilters();
  const navigate = useNavigate();
  const mandals = useMemo(() => groupBy(filtered, "mandal"), [filtered]);

  const columns: Column<Aggregate>[] = [
    { key: "name", header: "Mandal", value: (m) => m.key },
    { key: "gps", header: "GPs", align: "right", value: (m) => m.gpCount },
    { key: "svc", header: "Services", align: "right", value: (m) => m.services },
    { key: "kwh", header: "Units", align: "right", value: (m) => Math.round(m.kwh), render: (m) => num(m.kwh) },
    { key: "bill", header: "Bill", align: "right", value: (m) => Math.round(m.bill), render: (m) => compactInr(m.bill) },
    { key: "due", header: "Due", align: "right", value: (m) => Math.round(m.due), render: (m) => compactInr(m.due) },
    { key: "arr", header: "Arrears", align: "right", value: (m) => Math.round(m.arrears), render: (m) => compactInr(m.arrears) },
    { key: "avgBill", header: "Avg Bill", align: "right", value: (m) => Math.round(m.avgBill), render: (m) => compactInr(m.avgBill) },
    { key: "pf", header: "Avg PF", align: "right", value: (m) => m.avgPf, render: (m) => m.avgPf.toFixed(2) },
    { key: "rmd", header: "Avg RMD", align: "right", value: (m) => m.avgRmd, render: (m) => m.avgRmd.toFixed(2) },
    {
      key: "risk",
      header: "Risk Score",
      align: "right",
      value: (m) => m.riskScore,
      render: (m) => (
        <Badge className={`border-0 ${m.riskScore > 75 ? "bg-destructive/15 text-destructive" : m.riskScore > 50 ? "bg-warning/20 text-warning" : m.riskScore > 25 ? "bg-info/15 text-info" : "bg-success/15 text-success"}`}>
          {m.riskScore}
        </Badge>
      ),
    },
  ];

  const ranked = [...mandals].sort((a, b) => a.riskScore - b.riskScore);

  return (
    <div className="space-y-5">
      <PageHeader title="Mandal Performance Dashboard" subtitle="Click any Mandal to drill down into its Gram Panchayats" />
      <LocationFilter />

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Top Performing Mandals" description="Lowest composite risk score">
          <ColumnBars data={ranked.slice(0, 8).map((m) => ({ name: m.key, value: m.riskScore }))} keys={[{ key: "value", color: "var(--chart-2)", label: "Risk" }]} />
        </ChartCard>
        <ChartCard title="Lowest Performing Mandals" description="Highest composite risk score">
          <ColumnBars data={[...ranked].reverse().slice(0, 8).map((m) => ({ name: m.key, value: m.riskScore }))} keys={[{ key: "value", color: "var(--chart-4)", label: "Risk" }]} />
        </ChartCard>
      </div>

      <ChartCard title="Mandal Consumption Heatmap" description="Units consumed per Mandal">
        <HeatGrid data={topN(mandals, (m) => m.kwh, 20).map((m) => ({ name: m.key, value: Math.round(m.kwh) }))} formatter={(v) => `${compactNum(v)} kWh`} />
      </ChartCard>

      <ChartCard title="Mandal Scorecard" description="Sortable and exportable performance table">
        <DataTable
          rows={mandals}
          columns={columns}
          exportName="mandal-performance"
          pageSize={12}
          onRowClick={(m) => {
            setFilter({ mandal: m.key });
            navigate({ to: "/gram-panchayat" });
          }}
        />
      </ChartCard>
    </div>
  );
}
