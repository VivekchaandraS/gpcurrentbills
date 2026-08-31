import { useMemo } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowDownRight, ArrowUpRight, CalendarRange, IndianRupee, TrendingDown, TrendingUp, Zap } from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, ScatterPlot } from "@/components/charts";
import { DataTable, type Column } from "@/components/data-table";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useFilters } from "@/lib/filter-store";
import {
  compactInr,
  compactNum,
  compareGroups,
  compareServices,
  delta,
  num,
  sum,
  type CompareRow,
  type ServiceCompare,
} from "@/lib/analytics";
import { serviceTypeLabel } from "@/lib/data";

export const Route = createFileRoute("/comparison")({
  head: () => ({
    meta: [
      { title: "Month-on-Month Comparison — GP Electricity Analytics" },
      {
        name: "description",
        content:
          "Compare Gram Panchayat electricity consumption, billing, arrears and dues between July 2026 and August 2026 with mandal, GP and service level deltas.",
      },
      { property: "og:title", content: "Month-on-Month Electricity Comparison" },
      {
        property: "og:description",
        content: "Track consumption spikes, arrears growth and dues movement across billing months.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ComparisonPage,
});

function ChangeBadge({ value, pct }: { value: string; pct: number; }) {
  const up = pct > 0;
  return (
    <Badge className={`border-0 ${up ? "bg-destructive/15 text-destructive" : pct < 0 ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}>
      {up ? "▲" : pct < 0 ? "▼" : "="} {value} ({Math.abs(pct).toFixed(1)}%)
    </Badge>
  );
}

function ComparisonPage() {
  const { filtered, prevFiltered, month, prevMonth } = useFilters();
  const navigate = useNavigate();

  const mandalRows = useMemo(() => compareGroups(prevFiltered, filtered, "mandal"), [prevFiltered, filtered]);
  const gpRows = useMemo(() => compareGroups(prevFiltered, filtered, "gp"), [prevFiltered, filtered]);
  const services = useMemo(() => compareServices(prevFiltered, filtered), [prevFiltered, filtered]);

  if (!prevMonth) {
    return (
      <div className="space-y-5">
        <PageHeader title="Month-on-Month Comparison" subtitle="Comparison needs at least two billing months" />
        <LocationFilter />
        <Card className="glass-card p-6 text-sm text-muted-foreground">
          {month.label} is the earliest billing month loaded, so there is nothing to compare it against. Select a later
          month from the billing month switch above.
        </Card>
      </div>
    );
  }

  const kwh = delta(sum(prevFiltered, "kwh"), sum(filtered, "kwh"));
  const bill = delta(sum(prevFiltered, "bill"), sum(filtered, "bill"));
  const arrears = delta(sum(prevFiltered, "arrears"), sum(filtered, "arrears"));
  const due = delta(sum(prevFiltered, "due"), sum(filtered, "due"));
  const svc = delta(prevFiltered.length, filtered.length);

  const spikes = services.filter((s) => s.prev && s.curr && s.kwh.pct > 50).sort((a, b) => b.kwh.pct - a.kwh.pct);
  const drops = services.filter((s) => s.prev && s.curr && s.kwh.pct < -50).sort((a, b) => a.kwh.pct - b.kwh.pct);
  const wentZero = services.filter((s) => s.prev && s.curr && s.prev.kwh > 0 && s.curr.kwh === 0);
  const arrearsJump = services.filter((s) => s.arrears.pct > 20 && s.arrears.change > 10000).sort((a, b) => b.arrears.change - a.arrears.change);
  const onlyOne = services.filter((s) => s.status !== "Both months");

  const topMovers = [...services]
    .filter((s) => s.prev && s.curr)
    .sort((a, b) => Math.abs(b.kwh.change) - Math.abs(a.kwh.change))
    .slice(0, 12);

  const groupColumns = (label: string): Column<CompareRow>[] => [
    { key: "key", header: label, value: (r) => r.key },
    { key: "services", header: "Services", align: "right", value: (r) => r.curr?.services ?? 0 },
    { key: "prevKwh", header: `Units ${prevMonth.label}`, align: "right", value: (r) => r.kwh.prev, render: (r) => num(r.kwh.prev) },
    { key: "currKwh", header: `Units ${month.label}`, align: "right", value: (r) => r.kwh.curr, render: (r) => num(r.kwh.curr) },
    {
      key: "kwhChange",
      header: "Units Change",
      align: "right",
      value: (r) => r.kwh.pct,
      render: (r) => <ChangeBadge value={num(Math.abs(r.kwh.change))} pct={r.kwh.pct} />,
    },
    { key: "prevBill", header: `Billing ${prevMonth.label}`, align: "right", value: (r) => r.bill.prev, render: (r) => compactInr(r.bill.prev) },
    { key: "currBill", header: `Billing ${month.label}`, align: "right", value: (r) => r.bill.curr, render: (r) => compactInr(r.bill.curr) },
    {
      key: "dueChange",
      header: "Dues Change",
      align: "right",
      value: (r) => r.due.pct,
      render: (r) => <ChangeBadge value={compactInr(Math.abs(r.due.change))} pct={r.due.pct} />,
    },
    {
      key: "arrearsChange",
      header: "Arrears Change",
      align: "right",
      value: (r) => r.arrears.pct,
      render: (r) => <ChangeBadge value={compactInr(Math.abs(r.arrears.change))} pct={r.arrears.pct} />,
    },
  ];

  const serviceColumns: Column<ServiceCompare>[] = [
    { key: "scno", header: "SC Number", value: (s) => s.scno },
    { key: "name", header: "Service", value: (s) => s.name },
    { key: "type", header: "Type", value: (s) => serviceTypeLabel(s.subCat) },
    { key: "gp", header: "Gram Panchayat", value: (s) => s.gp },
    { key: "mandal", header: "Mandal", value: (s) => s.mandal },
    { key: "prevKwh", header: `Units ${prevMonth.label}`, align: "right", value: (s) => s.kwh.prev, render: (s) => num(s.kwh.prev) },
    { key: "currKwh", header: `Units ${month.label}`, align: "right", value: (s) => s.kwh.curr, render: (s) => num(s.kwh.curr) },
    {
      key: "kwhChange",
      header: "Units Change",
      align: "right",
      value: (s) => s.kwh.pct,
      render: (s) => <ChangeBadge value={num(Math.abs(s.kwh.change))} pct={s.kwh.pct} />,
    },
    { key: "billChange", header: "Bill Change", align: "right", value: (s) => s.bill.change, render: (s) => compactInr(s.bill.change) },
    { key: "dueChange", header: "Due Change", align: "right", value: (s) => s.due.change, render: (s) => compactInr(s.due.change) },
    { key: "status", header: "Status", value: (s) => s.status },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Month-on-Month Comparison"
        subtitle={`${prevMonth.label} vs ${month.label} · consumption, billing, arrears and dues movement`}
      />
      <LocationFilter />

      <KpiGrid>
        <KpiCard
          index={0}
          label={`Units Consumed (${month.label})`}
          value={compactNum(kwh.curr)}
          sub={`${prevMonth.label}: ${compactNum(kwh.prev)}`}
          icon={Zap}
          delta={kwh}
          deltaFormat={compactNum}
          deltaInverse
          deltaLabel="vs last month"
        />
        <KpiCard
          index={1}
          label={`Current Billing (${month.label})`}
          value={compactInr(bill.curr)}
          sub={`${prevMonth.label}: ${compactInr(bill.prev)}`}
          icon={IndianRupee}
          tone="info"
          delta={bill}
          deltaFormat={compactInr}
          deltaInverse
          deltaLabel="vs last month"
        />
        <KpiCard
          index={2}
          label="Arrears"
          value={compactInr(arrears.curr)}
          sub={`${prevMonth.label}: ${compactInr(arrears.prev)}`}
          icon={ArrowUpRight}
          tone="warning"
          delta={arrears}
          deltaFormat={compactInr}
          deltaInverse
          deltaLabel="vs last month"
        />
        <KpiCard
          index={3}
          label="Total Outstanding Due"
          value={compactInr(due.curr)}
          sub={`${prevMonth.label}: ${compactInr(due.prev)}`}
          icon={ArrowDownRight}
          tone="destructive"
          delta={due}
          deltaFormat={compactInr}
          deltaInverse
          deltaLabel="vs last month"
        />
        <KpiCard
          index={4}
          label="Services Billed"
          value={num(svc.curr)}
          sub={`${prevMonth.label}: ${num(svc.prev)}`}
          icon={CalendarRange}
          delta={svc}
          deltaLabel="vs last month"
        />
        <KpiCard index={5} label="Consumption Spikes >50%" value={num(spikes.length)} icon={TrendingUp} tone="destructive" />
        <KpiCard index={6} label="Consumption Drops >50%" value={num(drops.length)} icon={TrendingDown} tone="success" />
        <KpiCard index={7} label="Meters Now Reading Zero" value={num(wentZero.length)} icon={TrendingDown} tone="warning" />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Top Movers by Consumption" description={`${prevMonth.label} vs ${month.label} units`}>
          <ColumnBars
            data={topMovers.map((s) => ({ name: s.scno, prev: s.kwh.prev, curr: s.kwh.curr }))}
            keys={[
              { key: "prev", color: "var(--chart-2)", label: prevMonth.label },
              { key: "curr", color: "var(--chart-1)", label: month.label },
            ]}
            valueFormatter={compactNum}
            height={340}
          />
        </ChartCard>
        <ChartCard title="Mandal Dues Movement" description="Outstanding dues by mandal across the two months">
          <ColumnBars
            data={[...mandalRows]
              .sort((a, b) => b.due.curr - a.due.curr)
              .slice(0, 12)
              .map((r) => ({ name: r.key, prev: r.due.prev, curr: r.due.curr }))}
            keys={[
              { key: "prev", color: "var(--chart-4)", label: prevMonth.label },
              { key: "curr", color: "var(--chart-3)", label: month.label },
            ]}
            valueFormatter={compactInr}
            height={340}
          />
        </ChartCard>
      </div>

      <ChartCard
        title={`${prevMonth.label} vs ${month.label} Units per Service`}
        description="Points well above the diagonal consumed far more this month"
      >
        <ScatterPlot
          data={services
            .filter((s) => s.prev && s.curr)
            .map((s) => ({ x: s.kwh.prev, y: s.kwh.curr, z: s.curr?.load ?? 0, name: s.scno }))}
          xLabel={`Units ${prevMonth.label}`}
          yLabel={`Units ${month.label}`}
          xFormatter={compactNum}
          yFormatter={compactNum}
          height={340}
        />
      </ChartCard>

      <ChartCard title="Mandal Comparison" description="Sortable month-on-month movement by mandal">
        <DataTable rows={mandalRows} columns={groupColumns("Mandal")} exportName="mandal-month-comparison" pageSize={12} />
      </ChartCard>

      <ChartCard title="Gram Panchayat Comparison" description="Sortable month-on-month movement by Gram Panchayat">
        <DataTable rows={gpRows} columns={groupColumns("Gram Panchayat")} exportName="gp-month-comparison" pageSize={12} />
      </ChartCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="glass-card p-5">
          <h2 className="font-display text-lg font-semibold">Biggest Consumption Spikes</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {spikes.slice(0, 8).map((s) => (
              <li key={s.scno} className="flex flex-wrap items-center gap-2 rounded-lg border p-2.5">
                <ChangeBadge value={num(s.kwh.change)} pct={s.kwh.pct} />
                <span className="font-medium">{s.name}</span>
                <span className="text-muted-foreground">
                  ({s.scno}) · {s.gp}, {s.mandal} · {num(s.kwh.prev)} → {num(s.kwh.curr)} kWh
                </span>
              </li>
            ))}
            {spikes.length ? null : <li className="text-muted-foreground">No service rose more than 50%.</li>}
          </ul>
        </Card>
        <Card className="glass-card p-5">
          <h2 className="font-display text-lg font-semibold">Largest Arrears Increases</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {arrearsJump.slice(0, 8).map((s) => (
              <li key={s.scno} className="flex flex-wrap items-center gap-2 rounded-lg border p-2.5">
                <ChangeBadge value={compactInr(s.arrears.change)} pct={s.arrears.pct} />
                <span className="font-medium">{s.name}</span>
                <span className="text-muted-foreground">
                  ({s.scno}) · {s.gp}, {s.mandal}
                </span>
              </li>
            ))}
            {arrearsJump.length ? null : <li className="text-muted-foreground">No significant arrears jump recorded.</li>}
          </ul>
        </Card>
      </div>

      {onlyOne.length ? (
        <Card className="glass-card p-5">
          <h2 className="font-display text-lg font-semibold">Services Present in Only One Month</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {num(onlyOne.filter((s) => s.status === "New this month").length)} new services appear in {month.label} and{" "}
            {num(onlyOne.filter((s) => s.status === "Missing this month").length)} services billed in {prevMonth.label}{" "}
            are absent this month — worth verifying with the ERO.
          </p>
        </Card>
      ) : null}

      <ChartCard title="Service Level Comparison Register" description="Click a row to open the full service profile">
        <DataTable
          rows={services}
          columns={serviceColumns}
          exportName="service-month-comparison"
          pageSize={15}
          onRowClick={(s) => navigate({ to: "/service/$scno", params: { scno: s.scno } })}
        />
      </ChartCard>
    </div>
  );
}
