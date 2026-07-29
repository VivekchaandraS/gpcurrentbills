import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, IndianRupee, Receipt, TrendingDown, Wallet, Zap } from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, DonutChart, HorizontalBars, ScatterPlot } from "@/components/charts";
import { DataTable, type Column } from "@/components/data-table";
import { ServiceTable } from "@/components/service-table";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useFilters } from "@/lib/filter-store";
import { aggregate, compactInr, compactNum, groupBy, inr, num, pct, topN, type Aggregate } from "@/lib/analytics";

export const Route = createFileRoute("/financial")({
  head: () => ({
    meta: [
      { title: "Financial Analysis — GP Electricity" },
      {
        name: "description",
        content:
          "Billing, arrears and outstanding dues across Mandals and Gram Panchayats with recovery priority ranking.",
      },
      { property: "og:title", content: "Financial Analysis" },
      { property: "og:description", content: "Bill, arrears, dues and recovery priorities for GP electricity services." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FinancialPage,
});

function FinancialPage() {
  const { filtered, setFilter } = useFilters();
  const stats = useMemo(() => aggregate("fin", filtered), [filtered]);
  const byMandal = useMemo(() => groupBy(filtered, "mandal"), [filtered]);
  const byGp = useMemo(() => groupBy(filtered, "gp"), [filtered]);

  const arrearsShare = stats.due > 0 ? (stats.arrears / stats.due) * 100 : 0;
  const zeroDue = filtered.filter((r) => r.due <= 0).length;
  const highDue = filtered.filter((r) => r.due > 100000);
  const lpSurcharge = filtered.reduce((a, r) => a + (Number(r.lpSurcharge) || 0), 0);
  const ecCharge = filtered.reduce((a, r) => a + (Number(r.ecCharge) || 0), 0);
  const fixCharge = filtered.reduce((a, r) => a + (Number(r.fixCharge) || 0), 0);

  const recovery = useMemo(
    () => topN(byGp, (g) => g.due, 25),
    [byGp],
  );

  const columns: Column<Aggregate>[] = [
    { key: "gp", header: "Gram Panchayat", value: (g) => g.key },
    { key: "services", header: "Services", align: "right", value: (g) => g.services },
    { key: "bill", header: "Current Bill", align: "right", value: (g) => g.bill, render: (g) => compactInr(g.bill) },
    { key: "arrears", header: "Arrears", align: "right", value: (g) => g.arrears, render: (g) => compactInr(g.arrears) },
    { key: "due", header: "Total Due", align: "right", value: (g) => g.due, render: (g) => compactInr(g.due) },
    {
      key: "share",
      header: "Arrears Share",
      align: "right",
      value: (g) => (g.due > 0 ? (g.arrears / g.due) * 100 : 0),
      render: (g) => pct(g.due > 0 ? (g.arrears / g.due) * 100 : 0),
    },
    {
      key: "priority",
      header: "Recovery Priority",
      align: "right",
      value: (g) => g.riskScore,
      render: (g) => (
        <Badge
          className={`border-0 ${g.riskScore > 60 ? "bg-destructive/15 text-destructive" : g.riskScore > 35 ? "bg-warning/20 text-warning" : "bg-success/15 text-success"}`}
        >
          {g.riskScore > 60 ? "Immediate" : g.riskScore > 35 ? "High" : "Routine"}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Financial Analysis"
        subtitle="Billing, arrears, outstanding dues and recovery prioritisation"
      />
      <LocationFilter />

      <KpiGrid>
        <KpiCard index={0} label="Current Bill" value={compactInr(stats.bill)} icon={Receipt} tone="info" />
        <KpiCard index={1} label="Arrears" value={compactInr(stats.arrears)} icon={IndianRupee} tone="warning" />
        <KpiCard index={2} label="Total Outstanding" value={compactInr(stats.due)} icon={Wallet} tone="destructive" />
        <KpiCard index={3} label="Arrears Share of Due" value={pct(arrearsShare)} icon={TrendingDown} tone="warning" />
        <KpiCard index={4} label="Average Bill / Service" value={compactInr(stats.avgBill)} icon={Receipt} />
        <KpiCard index={5} label="Late Payment Surcharge" value={compactInr(lpSurcharge)} icon={AlertTriangle} tone="destructive" />
        <KpiCard index={6} label="Energy Charges" value={compactInr(ecCharge)} icon={Zap} />
        <KpiCard index={7} label="Services with Nil Due" value={`${num(zeroDue)} / ${num(stats.services)}`} icon={Wallet} tone="success" />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Bill vs Arrears vs Due by Mandal" description="Click a bar to drill into the Mandal">
          <ColumnBars
            data={byMandal.map((m) => ({
              name: m.key,
              bill: Math.round(m.bill),
              arrears: Math.round(m.arrears),
              due: Math.round(m.due),
            }))}
            keys={[
              { key: "bill", color: "var(--chart-1)", label: "Current Bill" },
              { key: "arrears", color: "var(--chart-4)", label: "Arrears" },
              { key: "due", color: "var(--chart-5)", label: "Total Due" },
            ]}
            valueFormatter={compactInr}
            height={340}
            onSelect={(name) => setFilter({ mandal: name })}
          />
        </ChartCard>

        <ChartCard title="Charge Composition" description="Break-up of the current month bill">
          <DonutChart
            data={[
              { name: "Energy Charges", value: Math.round(ecCharge) },
              { name: "Fixed Charges", value: Math.round(fixCharge) },
              { name: "LP Surcharge", value: Math.round(lpSurcharge) },
              { name: "Other", value: Math.max(0, Math.round(stats.bill - ecCharge - fixCharge - lpSurcharge)) },
            ]}
            valueFormatter={compactInr}
            height={340}
          />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Top Gram Panchayats by Outstanding Due">
          <HorizontalBars
            data={topN(byGp, (g) => g.due, 15).map((g) => ({ name: g.key, value: Math.round(g.due) }))}
            valueFormatter={compactInr}
            height={400}
            color="var(--chart-5)"
            onSelect={(name) => setFilter({ gp: name })}
          />
        </ChartCard>
        <ChartCard title="Consumption vs Outstanding Due" description="Bubble size represents connected load">
          <ScatterPlot
            data={filtered.map((r) => ({ x: r.kwh, y: r.due, z: r.load, name: r.scno }))}
            xLabel="Units (kWh)"
            yLabel="Due (₹)"
            xFormatter={compactNum}
            yFormatter={compactInr}
            height={400}
          />
        </ChartCard>
      </div>

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">Recovery Action Summary</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Total outstanding liability in the current selection is {inr(stats.due)}, of which {inr(stats.arrears)} (
          {pct(arrearsShare)}) is carried-forward arrears. {num(highDue.length)} individual service connections carry a due
          above ₹1 lakh and account for {compactInr(highDue.reduce((a, r) => a + r.due, 0))}. Late payment surcharge of{" "}
          {compactInr(lpSurcharge)} has already been levied and can be avoided through timely settlement.
        </p>
      </Card>

      <ChartCard title="Recovery Priority Ranking" description="Gram Panchayats ranked by outstanding due">
        <DataTable rows={recovery} columns={columns} exportName="recovery-priority" pageSize={12} onRowClick={(g) => setFilter({ gp: g.key })} />
      </ChartCard>

      <ChartCard title="Highest Due Service Connections">
        <ServiceTable rows={topN(filtered, (r) => r.due, 100)} exportName="highest-due-services" />
      </ChartCard>
    </div>
  );
}
