import { useCallback, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Brain, Download, Gauge, Layers, Play, Target, TrendingUp } from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { HorizontalBars, ScatterPlot } from "@/components/charts";
import { DataTable, type Column } from "@/components/data-table";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFilters } from "@/lib/filter-store";
import { compactInr, compactNum, downloadCsv, inr, num } from "@/lib/analytics";
import { serviceTypeLabel, type Record as Rec } from "@/lib/data";
import { buildForecastDataset, baselinePredictions, type TargetKey } from "@/lib/ml/dataset";
import { forestPredictAll, trainForest, type TrainedForest } from "@/lib/ml/random-forest";
import { regressionMetrics, type RegressionMetrics } from "@/lib/ml/metrics";

export const Route = createFileRoute("/forecast")({
  head: () => ({
    meta: [
      { title: "Consumption Forecast (Random Forest) — GP Electricity" },
      {
        name: "description",
        content:
          "Random Forest regression trained on monthly Gram Panchayat billing data to predict next month electricity units and bill amount.",
      },
      { property: "og:title", content: "Consumption Forecast — Random Forest" },
      {
        property: "og:description",
        content: "Next-month units and bill prediction with MAE, RMSE, R2 and feature importance.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ForecastPage,
});

interface Result {
  target: TargetKey;
  forest: TrainedForest;
  metrics: RegressionMetrics;
  baseline: RegressionMetrics;
  note: string;
  splitMode: string;
  trainSize: number;
  testSize: number;
  scatter: { x: number; y: number; name: string }[];
  forecasts: {
    scno: string;
    name: string;
    gp: string;
    mandal: string;
    subCat: string;
    current: number;
    predicted: number;
    change: number;
  }[];
}

function ForecastPage() {
  const { filtered, filters } = useFilters();
  const navigate = useNavigate();
  const [target, setTarget] = useState<TargetKey>("kwh");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  const fmt = target === "kwh" ? num : inr;
  const compact = target === "kwh" ? compactNum : compactInr;
  const unitLabel = target === "kwh" ? "units (kWh)" : "bill amount";

  const matcher = useCallback(
    (r: Rec) =>
      (!filters.division || r.division === filters.division) &&
      (!filters.subdivision || r.subdivision === filters.subdivision) &&
      (!filters.section || r.section === filters.section) &&
      (!filters.mandal || r.mandal === filters.mandal) &&
      (!filters.gp || r.gp === filters.gp) &&
      (!filters.serviceType || r.subCat === filters.serviceType),
    [filters],
  );

  const run = useCallback(() => {
    setBusy(true);
    setTimeout(() => {
      const ds = buildForecastDataset(matcher, target);
      if (!ds.train.length) {
        setResult(null);
        setBusy(false);
        return;
      }
      const forest = trainForest(
        ds.train.map((s) => s.x),
        ds.train.map((s) => s.y),
        ds.featureNames,
        { trees: 40, maxDepth: 10 },
      );
      const actual = ds.test.map((s) => s.y);
      const predicted = forestPredictAll(
        forest,
        ds.test.map((s) => s.x),
      );
      const naive = baselinePredictions(ds.test, target);
      const candPred = forestPredictAll(
        forest,
        ds.candidates.map((c) => c.x),
      );

      setResult({
        target,
        forest,
        metrics: regressionMetrics(actual, predicted),
        baseline: regressionMetrics(actual, naive),
        note: ds.note,
        splitMode: ds.splitMode,
        trainSize: ds.train.length,
        testSize: ds.test.length,
        scatter: ds.test.map((s, i) => ({ x: s.y, y: predicted[i], name: s.scno })),
        forecasts: ds.candidates.map((c, i) => ({
          scno: c.scno,
          name: c.name,
          gp: c.gp,
          mandal: c.mandal,
          subCat: c.subCat,
          current: c.current,
          predicted: candPred[i],
          change: c.current > 0 ? ((candPred[i] - c.current) / c.current) * 100 : 0,
        })),
      });
      setBusy(false);
    }, 30);
  }, [matcher, target]);

  const gpForecast = useMemo(() => {
    if (!result) return [];
    const map = new Map<string, { gp: string; current: number; predicted: number; services: number }>();
    for (const f of result.forecasts) {
      const e = map.get(f.gp) ?? { gp: f.gp, current: 0, predicted: 0, services: 0 };
      e.current += f.current;
      e.predicted += f.predicted;
      e.services += 1;
      map.set(f.gp, e);
    }
    return Array.from(map.values()).sort((a, b) => b.predicted - a.predicted);
  }, [result]);

  const importance = useMemo(() => {
    if (!result) return [];
    return result.forest.featureNames
      .map((n, i) => ({ name: n, value: result.forest.importance[i] * 100 }))
      .sort((a, b) => b.value - a.value);
  }, [result]);

  const exportModel = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result.forest)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gp_energyx_random_forest_${result.target}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const serviceColumns: Column<Result["forecasts"][number]>[] = [
    { key: "scno", header: "SC Number", value: (r) => r.scno },
    { key: "name", header: "Service", value: (r) => r.name },
    { key: "type", header: "Type", value: (r) => serviceTypeLabel(r.subCat) },
    { key: "gp", header: "Gram Panchayat", value: (r) => r.gp },
    { key: "current", header: "Current", align: "right", value: (r) => r.current, render: (r) => fmt(r.current) },
    {
      key: "predicted",
      header: "Predicted next month",
      align: "right",
      value: (r) => r.predicted,
      render: (r) => fmt(Math.round(r.predicted)),
    },
    {
      key: "change",
      header: "Change",
      align: "right",
      value: (r) => r.change,
      render: (r) => (
        <Badge
          className={`border-0 ${r.change > 15 ? "bg-destructive/10 text-destructive" : r.change < -15 ? "bg-info/10 text-info" : "bg-success/10 text-success"}`}
        >
          {r.change > 0 ? "+" : ""}
          {r.change.toFixed(1)}%
        </Badge>
      ),
    },
  ];

  const gpColumns: Column<(typeof gpForecast)[number]>[] = [
    { key: "gp", header: "Gram Panchayat", value: (r) => r.gp },
    { key: "services", header: "Services", align: "right", value: (r) => r.services },
    { key: "current", header: "Current total", align: "right", value: (r) => r.current, render: (r) => fmt(r.current) },
    {
      key: "predicted",
      header: "Predicted total",
      align: "right",
      value: (r) => r.predicted,
      render: (r) => fmt(Math.round(r.predicted)),
    },
    {
      key: "change",
      header: "Change",
      align: "right",
      value: (r) => (r.current > 0 ? ((r.predicted - r.current) / r.current) * 100 : 0),
      render: (r) => `${r.current > 0 ? (((r.predicted - r.current) / r.current) * 100).toFixed(1) : "0.0"}%`,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Consumption Forecast"
        subtitle="Random Forest regression trained in the browser on the loaded billing months to predict next month's consumption"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={target} onValueChange={(v) => setTarget(v as TargetKey)}>
              <SelectTrigger className="w-[190px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="kwh">Predict units (kWh)</SelectItem>
                <SelectItem value="bill">Predict bill amount</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={run} disabled={busy}>
              <Play className="size-4" /> {busy ? "Training…" : result ? "Retrain model" : "Train model"}
            </Button>
            {result ? (
              <Button variant="outline" onClick={exportModel}>
                <Download className="size-4" /> Model JSON
              </Button>
            ) : null}
          </div>
        }
      />
      <LocationFilter />

      {!result ? (
        <Card className="glass-card p-6">
          <h2 className="font-display text-lg font-semibold">Random Forest regression</h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            The model learns from {num(filtered.length)} services in the current selection. Each service contributes its
            previous units, KVAH, bill, arrears, dues, sanctioned load, power factor, recorded maximum demand, service
            type, month index and its Gram Panchayat / Mandal averages. The target is next month's {unitLabel}.
            Press <strong>Train model</strong> to fit the forest and see accuracy, feature importance and per-service
            forecasts.
          </p>
        </Card>
      ) : (
        <>
          <Card className="glass-card p-4 text-sm text-muted-foreground">{result.note}</Card>

          <KpiGrid>
            <KpiCard index={0} label="Training rows" value={num(result.trainSize)} icon={Layers} />
            <KpiCard index={1} label="Test rows" value={num(result.testSize)} icon={Target} tone="info" />
            <KpiCard index={2} label="MAE" value={fmt(Math.round(result.metrics.mae))} icon={Gauge} tone="warning" />
            <KpiCard index={3} label="RMSE" value={fmt(Math.round(result.metrics.rmse))} icon={Gauge} tone="warning" />
            <KpiCard index={4} label="R² score" value={result.metrics.r2.toFixed(3)} icon={Brain} tone="success" />
            <KpiCard
              index={5}
              label="Baseline MAE (same as last month)"
              value={fmt(Math.round(result.baseline.mae))}
              sub={result.metrics.mae < result.baseline.mae ? "Model beats the naive guess" : "Naive guess still ahead"}
              icon={TrendingUp}
              tone={result.metrics.mae < result.baseline.mae ? "success" : "destructive"}
            />
          </KpiGrid>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Feature importance" description="Share of total variance reduction per feature">
              <HorizontalBars
                data={importance}
                valueFormatter={(v) => `${v.toFixed(1)}%`}
                height={380}
                color="var(--chart-2)"
              />
            </ChartCard>
            <ChartCard title="Actual vs predicted" description="Points on the diagonal are perfect predictions">
              <ScatterPlot
                data={result.scatter}
                xLabel={`Actual ${unitLabel}`}
                yLabel={`Predicted ${unitLabel}`}
                xFormatter={compact}
                yFormatter={compact}
                height={380}
              />
            </ChartCard>
          </div>

          <ChartCard
            title="Next-month forecast by Gram Panchayat"
            description="Sum of predicted service-level values"
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadCsv(
                    "gp-forecast",
                    ["Gram Panchayat", "Services", "Current", "Predicted"],
                    gpForecast.map((g) => [g.gp, g.services, Math.round(g.current), Math.round(g.predicted)]),
                  )
                }
              >
                <Download className="size-4" /> CSV
              </Button>
            }
          >
            <DataTable rows={gpForecast} columns={gpColumns} exportName="gp-forecast" pageSize={12} />
          </ChartCard>

          <ChartCard title="Service-level forecast" description="Click a row to open the service profile">
            <DataTable
              rows={result.forecasts}
              columns={serviceColumns}
              exportName="service-forecast"
              pageSize={15}
              onRowClick={(r) => navigate({ to: "/service/$scno", params: { scno: r.scno } })}
            />
          </ChartCard>
        </>
      )}
    </div>
  );
}
