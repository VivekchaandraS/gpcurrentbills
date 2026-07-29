import { useMemo } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Activity, ClipboardCheck, Radar, SearchCheck } from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, ScatterPlot } from "@/components/charts";
import { DataTable, type Column } from "@/components/data-table";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useFilters } from "@/lib/filter-store";
import { PEER_FLAG_META, compactNum, num, peerAnalysis, pct, type PeerFlag, type PeerRow } from "@/lib/analytics";
import { serviceTypeLabel } from "@/lib/data";

export const Route = createFileRoute("/peer-comparison")({
  head: () => ({
    meta: [
      { title: "Peer Comparison & Anomaly Detection — GP Electricity" },
      {
        name: "description",
        content:
          "Compare each service against peers of the same connected load, service type and tariff to detect abnormal electricity consumption.",
      },
      { property: "og:title", content: "Peer Comparison & Anomaly Detection" },
      { property: "og:description", content: "Detect services consuming far above their peer-group median." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PeerPage,
});

const FLAGS: PeerFlag[] = ["Normal", "Slightly High", "High", "Very High", "Inspection Recommended"];

function PeerPage() {
  const { filtered } = useFilters();
  const navigate = useNavigate();
  const peers = useMemo(() => peerAnalysis(filtered), [filtered]);

  const count = (f: PeerFlag) => peers.filter((p) => p.flag === f).length;
  const inspection = peers.filter((p) => p.flag === "Inspection Recommended" || p.flag === "Very High");
  const groups = new Set(peers.map((p) => p.peerKey)).size;

  const columns: Column<PeerRow>[] = [
    {
      key: "flag",
      header: "Flag",
      value: (p) => p.flag,
      render: (p) => (
        <Badge className={`border-0 ${PEER_FLAG_META[p.flag].badge}`}>
          {PEER_FLAG_META[p.flag].dot} {p.flag}
        </Badge>
      ),
    },
    {
      key: "deviation",
      header: "Deviation",
      align: "right",
      value: (p) => p.deviation,
      render: (p) => `${p.deviation > 0 ? "+" : ""}${pct(p.deviation, 0)}`,
    },
    { key: "scno", header: "SC Number", value: (p) => p.record.scno },
    { key: "name", header: "Service", value: (p) => p.record.name },
    { key: "type", header: "Type", value: (p) => serviceTypeLabel(p.record.subCat) },
    { key: "gp", header: "Gram Panchayat", value: (p) => p.record.gp },
    { key: "mandal", header: "Mandal", value: (p) => p.record.mandal },
    { key: "peer", header: "Peer Group", value: (p) => p.peerKey },
    { key: "peers", header: "Peers", align: "right", value: (p) => p.peerCount },
    { key: "kwh", header: "Units", align: "right", value: (p) => p.record.kwh, render: (p) => num(p.record.kwh) },
    {
      key: "median",
      header: "Peer Median",
      align: "right",
      value: (p) => p.peerMedianKwh,
      render: (p) => num(p.peerMedianKwh),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Peer Comparison & Anomaly Detection"
        subtitle="Every service benchmarked against peers with identical connected load, service type and tariff category"
      />
      <LocationFilter />

      <KpiGrid>
        <KpiCard index={0} label="Services Benchmarked" value={num(peers.length)} icon={Radar} />
        <KpiCard index={1} label="Peer Groups" value={num(groups)} icon={Activity} tone="info" />
        <KpiCard index={2} label="Inspection Recommended" value={num(count("Inspection Recommended"))} icon={SearchCheck} tone="destructive" />
        <KpiCard index={3} label="Very High Deviation" value={num(count("Very High"))} icon={ClipboardCheck} tone="destructive" />
        <KpiCard index={4} label="High Deviation" value={num(count("High"))} icon={ClipboardCheck} tone="warning" />
        <KpiCard index={5} label="Within Normal Range" value={num(count("Normal"))} icon={ClipboardCheck} tone="success" />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Deviation Flag Distribution">
          <ColumnBars
            data={FLAGS.map((f) => ({ name: f, value: count(f) }))}
            keys={[{ key: "value", color: "var(--chart-3)", label: "Services" }]}
            height={320}
          />
        </ChartCard>
        <ChartCard title="Consumption vs Peer Median" description="Points far above the diagonal are anomalies">
          <ScatterPlot
            data={peers.map((p) => ({ x: p.peerMedianKwh, y: p.record.kwh, z: p.record.load, name: p.record.scno }))}
            xLabel="Peer Median Units (kWh)"
            yLabel="Service Units (kWh)"
            xFormatter={compactNum}
            yFormatter={compactNum}
            height={320}
          />
        </ChartCard>
      </div>

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">How peer benchmarking works</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Services are grouped by identical connected load, service sub-category (Water Works or Street Lights) and
          tariff category. Groups with fewer than three members are excluded as statistically unreliable. Each service is
          then compared with the median consumption of its group: deviations above 30% are flagged Slightly High, above
          75% High, above 150% Very High and above 250% are escalated for physical inspection.{" "}
          {num(inspection.length)} services currently exceed the inspection threshold.
        </p>
      </Card>

      {inspection.length ? (
        <Card className="glass-card p-5">
          <h2 className="font-display text-lg font-semibold">Top Inspection Recommendations</h2>
          <ul className="mt-3 space-y-3">
            {inspection.slice(0, 6).map((p) => (
              <li key={p.record.scno} className="rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={`border-0 ${PEER_FLAG_META[p.flag].badge}`}>{PEER_FLAG_META[p.flag].dot} {p.flag}</Badge>
                  <span className="font-medium">{p.record.name}</span>
                  <span className="text-muted-foreground">({p.record.scno}) · {p.record.gp}, {p.record.mandal}</span>
                </div>
                <p className="mt-1 text-muted-foreground">{p.recommendation}</p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <ChartCard title="Peer Deviation Register" description="Click a row to open the full service profile">
        <DataTable
          rows={peers}
          columns={columns}
          exportName="peer-comparison"
          pageSize={15}
          onRowClick={(p) => navigate({ to: "/service/$scno", params: { scno: p.record.scno } })}
        />
      </ChartCard>
    </div>
  );
}
