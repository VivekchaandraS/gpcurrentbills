import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useFilters } from "@/lib/filter-store";
import { aggregate, compactInr, compactNum, downloadCsv, groupBy, num, peerAnalysis, pct } from "@/lib/analytics";
import { buildInsights } from "@/lib/insights";
import { BILL_MONTH, DISTRICT, serviceTypeLabel } from "@/lib/data";

export const Route = createFileRoute("/reports")({
  head: () => ({
    meta: [
      { title: "Reports & Exports — GP Electricity" },
      {
        name: "description",
        content:
          "Download consolidated CSV reports and print a ready-to-file summary of Gram Panchayat electricity performance.",
      },
      { property: "og:title", content: "Reports & Exports" },
      { property: "og:description", content: "Consolidated CSV exports and printable summary reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ReportsPage,
});

function ReportsPage() {
  const { filtered } = useFilters();
  const stats = useMemo(() => aggregate("report", filtered), [filtered]);
  const byMandal = useMemo(() => groupBy(filtered, "mandal"), [filtered]);
  const byGp = useMemo(() => groupBy(filtered, "gp"), [filtered]);
  const insights = useMemo(() => buildInsights(filtered), [filtered]);
  const peers = useMemo(() => peerAnalysis(filtered), [filtered]);

  const aggHeaders = ["Name", "Services", "Units (kWh)", "Connected Load (kW)", "Bill", "Arrears", "Due", "Avg PF", "Risk Score"];
  const aggRows = (list: typeof byGp) =>
    list.map((a) => [a.key, a.services, Math.round(a.kwh), a.load, Math.round(a.bill), Math.round(a.arrears), Math.round(a.due), a.avgPf.toFixed(2), a.riskScore]);

  const reports = [
    {
      title: "Full Service Register",
      description: `Every service connection in the current selection (${num(filtered.length)} rows) with consumption, financial and technical fields.`,
      action: () =>
        downloadCsv(
          "gp-service-register.csv",
          ["SC No", "Service", "Type", "GP", "Mandal", "Section", "Subdivision", "Division", "Load", "Units", "KVAH", "RMD", "PF", "Bill", "Arrears", "Due"],
          filtered.map((r) => [
            r.scno,
            r.name,
            serviceTypeLabel(r.subCat),
            r.gp,
            r.mandal,
            r.section,
            r.subdivision,
            r.division,
            r.load,
            r.kwh,
            r.kvah,
            r.rmd,
            r.pf,
            Math.round(r.bill),
            Math.round(r.arrears),
            Math.round(r.due),
          ]),
        ),
    },
    {
      title: "Mandal Performance Report",
      description: `Aggregated performance for ${num(byMandal.length)} Mandals including risk scores.`,
      action: () => downloadCsv("mandal-performance.csv", aggHeaders, aggRows(byMandal)),
    },
    {
      title: "Gram Panchayat Scorecard Report",
      description: `Aggregated scorecard for ${num(byGp.length)} Gram Panchayats.`,
      action: () => downloadCsv("gp-scorecard.csv", aggHeaders, aggRows(byGp)),
    },
    {
      title: "Peer Anomaly Report",
      description: `${num(peers.length)} benchmarked services with deviation percentage and inspection flag.`,
      action: () =>
        downloadCsv(
          "peer-anomaly-report.csv",
          ["SC No", "Service", "GP", "Mandal", "Peer Group", "Peers", "Units", "Peer Median", "Deviation %", "Flag", "Recommendation"],
          peers.map((p) => [
            p.record.scno,
            p.record.name,
            p.record.gp,
            p.record.mandal,
            p.peerKey,
            p.peerCount,
            p.record.kwh,
            Math.round(p.peerMedianKwh),
            p.deviation.toFixed(1),
            p.flag,
            p.recommendation,
          ]),
        ),
    },
    {
      title: "AI Insight Summary",
      description: "Narrative findings and severity for briefing notes.",
      action: () =>
        downloadCsv(
          "ai-insight-summary.csv",
          ["Title", "Detail", "Severity"],
          insights.insights.map((i) => [i.title, i.detail, i.tone]),
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Exports"
        subtitle={`${DISTRICT} · Billing month ${BILL_MONTH}`}
        action={
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="mr-2 size-4" /> Print summary
          </Button>
        }
      />
      <LocationFilter />

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">Executive Summary for Filing</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Service Connections", num(stats.services)],
            ["Gram Panchayats", num(stats.gpCount)],
            ["Units Consumed", `${compactNum(stats.kwh)} kWh`],
            ["Connected Load", `${num(stats.load, 1)} kW`],
            ["Current Bill", compactInr(stats.bill)],
            ["Arrears", compactInr(stats.arrears)],
            ["Total Due", compactInr(stats.due)],
            ["Average Power Factor", stats.avgPf.toFixed(2)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border p-3">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
              <p className="mt-1 font-display text-lg font-semibold">{value}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          Arrears represent {pct(stats.due > 0 ? (stats.arrears / stats.due) * 100 : 0)} of the total outstanding
          liability. {num(insights.criticalServices.length)} services fall in the High or Critical risk bands and{" "}
          {num(insights.inspection.length)} services are recommended for physical inspection.
        </p>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {reports.map((r) => (
          <Card key={r.title} className="glass-card flex h-full flex-col justify-between gap-3 p-4">
            <div className="flex items-start gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <FileSpreadsheet className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="font-medium">{r.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{r.description}</p>
              </div>
            </div>
            <Button size="sm" variant="outline" className="self-start" onClick={r.action}>
              <Download className="mr-2 size-4" /> Download CSV
            </Button>
          </Card>
        ))}
      </div>

      <ChartCard title="Report Scope" description="Reports always follow the currently applied location and service filters">
        <p className="text-sm text-muted-foreground">
          The current scope covers {num(stats.services)} service connections across {num(stats.gpCount)} Gram Panchayats
          and {num(stats.mandalCount)} Mandals, comprising {num(stats.waterWorks)} water works and{" "}
          {num(stats.streetLights)} street light connections. Adjust the filters above to narrow any export.
        </p>
      </ChartCard>
    </div>
  );
}
