import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Download, Radar, ScanSearch, ShieldCheck, Sigma } from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ColumnBars, ScatterPlot } from "@/components/charts";
import { DataTable, type Column } from "@/components/data-table";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFilters } from "@/lib/filter-store";
import { compactInr, compactNum, downloadCsv, inr, num, peerAnalysis } from "@/lib/analytics";
import { serviceTypeLabel } from "@/lib/data";
import { ANOMALY_FEATURES, buildAnomalyMatrix } from "@/lib/ml/dataset";
import { anomalyScores, scoreThreshold, trainIsolationForest } from "@/lib/ml/isolation-forest";

export const Route = createFileRoute("/anomalies")({
  head: () => ({
    meta: [
      { title: "Anomaly Detection (Isolation Forest) — GP Electricity" },
      {
        name: "description",
        content:
          "Unsupervised Isolation Forest scoring of every Gram Panchayat electricity service on units, KVAH, load, power factor, demand, bill and arrears.",
      },
      { property: "og:title", content: "Anomaly Detection — Isolation Forest" },
      {
        property: "og:description",
        content: "Ranked list of unusual electricity services with 0-1 anomaly scores and investigation priorities.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AnomalyPage,
});

function AnomalyPage() {
  const { filtered } = useFilters();
  const navigate = useNavigate();
  const [contamination, setContamination] = useState("0.05");

  const scored = useMemo(() => {
    if (!filtered.length) return [];
    const X = buildAnomalyMatrix(filtered);
    const forest = trainIsolationForest(X, ANOMALY_FEATURES, { contamination: Number(contamination) });
    const scores = anomalyScores(forest, X);
    const cut = scoreThreshold(scores, Number(contamination));
    return filtered
      .map((r, i) => ({ record: r, score: scores[i], unusual: scores[i] >= cut }))
      .sort((a, b) => b.score - a.score);
  }, [filtered, contamination]);

  const unusual = scored.filter((s) => s.unusual);

  const peerFlagged = useMemo(() => {
    const set = new Set(
      peerAnalysis(filtered)
        .filter((p) => p.flag === "Very High" || p.flag === "Inspection Recommended")
        .map((p) => p.record.scno),
    );
    return set;
  }, [filtered]);

  const agreement = unusual.filter((u) => peerFlagged.has(u.record.scno)).length;

  const distribution = useMemo(() => {
    const buckets = new Array(10).fill(0);
    for (const s of scored) {
      const b = Math.min(9, Math.floor(s.score * 10));
      buckets[b] += 1;
    }
    return buckets.map((v, i) => ({ name: `${(i / 10).toFixed(1)}–${((i + 1) / 10).toFixed(1)}`, value: v }));
  }, [scored]);

  const columns: Column<(typeof scored)[number]>[] = [
    {
      key: "label",
      header: "Label",
      value: (s) => (s.unusual ? "Unusual" : "Normal"),
      render: (s) => (
        <Badge className={`border-0 ${s.unusual ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success"}`}>
          {s.unusual ? "⚠ Unusual" : "✓ Normal"}
        </Badge>
      ),
    },
    { key: "score", header: "Score", align: "right", value: (s) => s.score, render: (s) => s.score.toFixed(3) },
    { key: "scno", header: "SC Number", value: (s) => s.record.scno },
    { key: "name", header: "Service", value: (s) => s.record.name },
    { key: "type", header: "Type", value: (s) => serviceTypeLabel(s.record.subCat) },
    { key: "gp", header: "Gram Panchayat", value: (s) => s.record.gp },
    { key: "mandal", header: "Mandal", value: (s) => s.record.mandal },
    { key: "kwh", header: "Units", align: "right", value: (s) => s.record.kwh, render: (s) => num(s.record.kwh) },
    { key: "bill", header: "Bill", align: "right", value: (s) => s.record.bill, render: (s) => inr(s.record.bill) },
    { key: "pf", header: "PF", align: "right", value: (s) => s.record.pf, render: (s) => s.record.pf.toFixed(2) },
    { key: "load", header: "Load (kW)", align: "right", value: (s) => s.record.load },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Anomaly Detection"
        subtitle="Isolation Forest scoring every service on units, KVAH, load, power factor, maximum demand, bill and arrears"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={contamination} onValueChange={setContamination}>
              <SelectTrigger className="w-[190px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0.01">Flag top 1%</SelectItem>
                <SelectItem value="0.03">Flag top 3%</SelectItem>
                <SelectItem value="0.05">Flag top 5%</SelectItem>
                <SelectItem value="0.1">Flag top 10%</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(
                  "anomaly-ranking",
                  ["Score", "Label", "SC Number", "Service", "Type", "GP", "Mandal", "Units", "Bill", "PF", "Load"],
                  scored.map((s) => [
                    s.score.toFixed(4),
                    s.unusual ? "Unusual" : "Normal",
                    s.record.scno,
                    s.record.name,
                    serviceTypeLabel(s.record.subCat),
                    s.record.gp,
                    s.record.mandal,
                    s.record.kwh,
                    s.record.bill,
                    s.record.pf,
                    s.record.load,
                  ]),
                )
              }
            >
              <Download className="size-4" /> Export ranking
            </Button>
          </div>
        }
      />
      <LocationFilter />

      <KpiGrid>
        <KpiCard index={0} label="Services scored" value={num(scored.length)} icon={Radar} />
        <KpiCard index={1} label="Flagged unusual" value={num(unusual.length)} icon={AlertTriangle} tone="destructive" />
        <KpiCard index={2} label="Normal" value={num(scored.length - unusual.length)} icon={ShieldCheck} tone="success" />
        <KpiCard
          index={3}
          label="Highest score"
          value={(scored[0]?.score ?? 0).toFixed(3)}
          sub={scored[0]?.record.gp}
          icon={Sigma}
          tone="warning"
        />
        <KpiCard
          index={4}
          label="Also flagged by peer rules"
          value={num(agreement)}
          sub="Both methods agree"
          icon={ScanSearch}
          tone="info"
        />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Anomaly score distribution" description="Higher scores are more isolated records">
          <ColumnBars
            data={distribution}
            keys={[{ key: "value", color: "var(--chart-4)", label: "Services" }]}
            height={340}
          />
        </ChartCard>
        <ChartCard title="Units vs bill" description="Unusual services sit away from the main cloud">
          <ScatterPlot
            data={unusual.map((s) => ({ x: s.record.kwh, y: s.record.bill, z: s.record.load, name: s.record.scno }))}
            xLabel="Units (kWh)"
            yLabel="Bill amount"
            xFormatter={compactNum}
            yFormatter={compactInr}
            height={340}
          />
        </ChartCard>
      </div>

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">How the Isolation Forest works</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Each service is described by eight standardised electricity features. Random isolation trees split the data at
          random values; records that separate from the rest after only a few splits receive a short path length and a
          high anomaly score. The score is normalised to 0–1 and the cut-off follows the selected contamination rate.
          {" "}
          {num(agreement)} of the {num(unusual.length)} flagged services are also flagged by the peer-median rules, so
          those deserve first attention.
        </p>
      </Card>

      <ChartCard title="Investigation ranking" description="Click a row to open the full service profile">
        <DataTable
          rows={scored}
          columns={columns}
          exportName="anomaly-detection"
          pageSize={15}
          onRowClick={(s) => navigate({ to: "/service/$scno", params: { scno: s.record.scno } })}
        />
      </ChartCard>
    </div>
  );
}
