import { useMemo } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, Activity, Gauge, IndianRupee, Receipt, Wallet, Zap } from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { ColumnBars } from "@/components/charts";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { MONTHS, meterStatusLabel, serviceTypeLabel } from "@/lib/data";
import { useFilters } from "@/lib/filter-store";
import {
  buildRiskContext,
  compactInr,
  delta,
  trendRisk,
  inr,
  median,
  num,
  pct,
  serviceRisk,
} from "@/lib/analytics";

export const Route = createFileRoute("/service/$scno")({
  head: ({ params }) => ({
    meta: [
      { title: `Service ${params.scno} — GP Electricity Profile` },
      {
        name: "description",
        content: `Complete electricity profile for service connection ${params.scno} including consumption, billing, demand and risk assessment.`,
      },
      { property: "og:title", content: `Service ${params.scno}` },
      { property: "og:description", content: "Full service connection profile and AI risk assessment." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ params }) => {
    const found = MONTHS.some((m) => m.records.some((r) => r.scno === params.scno));
    if (!found) throw notFound();
    return null;
  },
  notFoundComponent: ServiceNotFound,
  component: ServicePage,
});

function ServiceNotFound() {
  return (
    <Card className="glass-card p-8 text-center">
      <h1 className="font-display text-xl font-semibold">Service connection not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The requested SC number does not exist in the current billing extract.
      </p>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/consumers">Back to consumers</Link>
      </Button>
    </Card>
  );
}

function ServicePage() {
  const { scno } = Route.useParams();
  const { month, prevMonth } = useFilters();
  const records = month.records;
  const record = useMemo(() => records.find((r) => r.scno === scno), [records, scno]);
  const prevRecord = useMemo(
    () => prevMonth?.records.find((r) => r.scno === scno) ?? null,
    [prevMonth, scno],
  );

  const ctx = useMemo(() => buildRiskContext(records), [records]);
  const peers = useMemo(
    () => (record ? records.filter((r) => r.load === record.load && r.subCat === record.subCat && r.cat === record.cat) : []),
    [records, record],
  );

  if (!record) return <ServiceNotFound />;

  const baseRisk = serviceRisk(record, ctx);
  const trend = trendRisk(prevRecord, record);
  const risk = {
    ...baseRisk,
    score: Math.min(100, baseRisk.score + trend.extra),
    reasons: [...baseRisk.reasons, ...trend.reasons],
  };
  const peerMedian = median(peers.map((p) => p.kwh));
  const deviation = peerMedian > 0 ? ((record.kwh - peerMedian) / peerMedian) * 100 : 0;
  const gpRows = records.filter((r) => r.gp === record.gp);
  const gpMedian = median(gpRows.map((r) => r.kwh));
  const unitsPerKw = record.load > 0 ? record.kwh / record.load : 0;

  const bandClass =
    risk.band === "Critical"
      ? "bg-destructive/15 text-destructive"
      : risk.band === "High"
        ? "bg-warning/20 text-warning"
        : risk.band === "Medium"
          ? "bg-info/15 text-info"
          : "bg-success/15 text-success";

  return (
    <div className="space-y-5">
      <PageHeader
        title={record.name}
        subtitle={`SC ${record.scno} · ${serviceTypeLabel(record.subCat)} · ${record.gp}, ${record.mandal} Mandal`}
        action={
          <Button asChild variant="outline" size="sm">
            <Link to="/consumers">
              <ArrowLeft className="mr-2 size-4" /> Back
            </Link>
          </Button>
        }
      />

      <Card className="glass-card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <Badge className={`border-0 ${bandClass}`}>Risk {risk.score}/100 · {risk.band}</Badge>
          <Badge variant="secondary">Meter: {meterStatusLabel(record.meterStatus)}</Badge>
          <Badge variant="secondary">{record.phase} phase</Badge>
          <Badge variant="secondary">Category {record.cat}</Badge>
          <Badge variant="secondary">Billing month {record.billMonth}</Badge>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          {record.name} ({record.scno}) at {record.address || record.gp} operates on a {record.load} kW connected load and
          consumed {num(record.kwh)} kWh this month, generating a bill of {inr(record.bill)}. Outstanding liability is{" "}
          {inr(record.due)} including {inr(record.arrears)} of arrears. Recorded maximum demand is{" "}
          {record.rmd.toFixed(2)} kVA at a power factor of {record.pf.toFixed(2)}. Consumption is{" "}
          {deviation >= 0 ? "above" : "below"} the peer-group median by {pct(Math.abs(deviation), 0)} across{" "}
          {peers.length} comparable services.
        </p>
      </Card>

      <KpiGrid>
        <KpiCard index={0} label="Units Consumed" value={`${num(record.kwh)} kWh`} icon={Zap} />
        <KpiCard index={1} label="KVAH" value={num(record.kvah)} icon={Activity} tone="info" />
        <KpiCard index={2} label="Connected Load" value={`${record.load} kW`} icon={Zap} />
        <KpiCard index={3} label="Maximum Demand" value={`${record.rmd.toFixed(2)} kVA`} icon={Activity} tone="warning" />
        <KpiCard index={4} label="Power Factor" value={record.pf.toFixed(2)} icon={Gauge} tone={record.pf >= 0.9 ? "success" : "warning"} />
        <KpiCard index={5} label="Current Bill" value={compactInr(record.bill)} icon={Receipt} tone="info" />
        <KpiCard index={6} label="Arrears" value={compactInr(record.arrears)} icon={IndianRupee} tone="warning" />
        <KpiCard index={7} label="Total Due" value={compactInr(record.due)} icon={Wallet} tone="destructive" />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Consumption Benchmark" description="This service against its peer group and Gram Panchayat median">
          <ColumnBars
            data={[
              { name: "This service", value: Math.round(record.kwh) },
              { name: "Peer median", value: Math.round(peerMedian) },
              { name: "GP median", value: Math.round(gpMedian) },
            ]}
            keys={[{ key: "value", color: "var(--chart-1)", label: "Units (kWh)" }]}
            height={300}
          />
        </ChartCard>
        <ChartCard title="Bill Composition">
          <ColumnBars
            data={[
              { name: "Energy charge", value: Math.round(record.ecCharge) },
              { name: "Fixed charge", value: Math.round(record.fixCharge) },
              { name: "LP surcharge", value: Math.round(record.lpSurcharge) },
              { name: "Arrears", value: Math.round(record.arrears) },
            ]}
            keys={[{ key: "value", color: "var(--chart-4)", label: "Amount" }]}
            valueFormatter={compactInr}
            height={300}
          />
        </ChartCard>
      </div>

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">Risk Assessment</h2>
        {risk.reasons.length ? (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {risk.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            No major risk drivers detected. This service is operating within normal parameters.
          </p>
        )}
        <Separator className="my-4" />
        <h3 className="text-sm font-semibold">Recommended actions</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {record.pf > 0 && record.pf < 0.85 ? <li>Install or re-rate a capacitor bank to correct the low power factor.</li> : null}
          {deviation > 75 ? <li>Depute a field team for physical inspection — consumption far exceeds comparable services.</li> : null}
          {record.due > 0 ? <li>Settle the outstanding due of {inr(record.due)} to avoid further late payment surcharge.</li> : null}
          {unitsPerKw > 400 ? <li>Review operating hours; units per kW of connected load is {num(unitsPerKw, 1)}.</li> : null}
          {record.meterStatus !== "1" ? <li>Replace or repair the meter — current status is {meterStatusLabel(record.meterStatus)}.</li> : null}
          <li>Record a monthly meter reading photograph for audit traceability.</li>
        </ul>
      </Card>

      {prevRecord ? (
        <Card className="glass-card p-5">
          <h2 className="font-display text-lg font-semibold">
            {prevMonth?.label} vs {month.label}
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: "Units (kWh)", d: delta(prevRecord.kwh, record.kwh), fmt: (n: number) => num(n), inverse: false },
              { label: "Current bill", d: delta(prevRecord.bill, record.bill), fmt: compactInr, inverse: false },
              { label: "Arrears", d: delta(prevRecord.arrears, record.arrears), fmt: compactInr, inverse: true },
              { label: "Total due", d: delta(prevRecord.due, record.due), fmt: compactInr, inverse: true },
              { label: "Power factor", d: delta(prevRecord.pf, record.pf), fmt: (n: number) => n.toFixed(2), inverse: false },
              { label: "Maximum demand", d: delta(prevRecord.rmd, record.rmd), fmt: (n: number) => n.toFixed(2), inverse: true },
            ].map((row) => {
              const good = row.inverse ? row.d.change <= 0 : row.d.change >= 0;
              return (
                <div key={row.label} className="rounded-lg border p-3">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">{row.label}</p>
                  <p className="mt-1 font-display text-lg font-semibold">{row.fmt(row.d.curr)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {prevMonth?.label}: {row.fmt(row.d.prev)}
                  </p>
                  {row.d.change !== 0 ? (
                    <p className={`mt-1 text-xs font-medium ${good ? "text-success" : "text-destructive"}`}>
                      {row.d.change > 0 ? "\u25b2" : "\u25bc"} {row.fmt(Math.abs(row.d.change))} ({Math.abs(row.d.pct).toFixed(1)}%)
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">No change</p>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">Service Details</h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["SC Number", record.scno],
            ["Unique SC Number", record.uscno],
            ["Service name", record.name],
            ["Address", record.address || "—"],
            ["Service type", serviceTypeLabel(record.subCat)],
            ["Gram Panchayat", record.gp],
            ["Mandal", record.mandal],
            ["Section", record.section],
            ["Subdivision", record.subdivision],
            ["Division", record.division],
            ["Circle", record.circle],
            ["Units per kW", num(unitsPerKw, 1)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border p-3">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
              <dd className="mt-1 truncate text-sm font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
