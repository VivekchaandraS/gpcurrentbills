import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Building2, CalendarRange, TrendingDown, TrendingUp } from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { LineTrend } from "@/components/charts";
import { DataTable, type Column } from "@/components/data-table";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useFilters } from "@/lib/filter-store";
import { MONTHS, type Record as Rec } from "@/lib/data";
import { aggregate, compactInr, compactNum, downloadCsv, median, num, pct } from "@/lib/analytics";

export const Route = createFileRoute("/gp-monthly")({
  head: () => ({
    meta: [
      { title: "GP Monthly Trends — Units, Bill, Dues & Arrears" },
      {
        name: "description",
        content:
          "Month-on-month trend of every Gram Panchayat's electricity units, billing, dues and arrears with trend lines and statistical anomaly detection.",
      },
      { property: "og:title", content: "Gram Panchayat Monthly Electricity Trends" },
      {
        property: "og:description",
        content: "Per-GP monthly units, bill, due and arrears trends with automatic anomaly flags.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GpMonthlyPage,
});

type MetricKey = "kwh" | "bill" | "due" | "arrears";

const METRICS: { key: MetricKey; label: string; format: (n: number) => string; inverse: boolean }[] = [
  { key: "kwh", label: "Units (kWh)", format: compactNum, inverse: false },
  { key: "bill", label: "Current bill", format: compactInr, inverse: false },
  { key: "due", label: "Total due", format: compactInr, inverse: true },
  { key: "arrears", label: "Arrears", format: compactInr, inverse: true },
];

interface GpSeries {
  gp: string;
  mandal: string;
  values: { [k in MetricKey]: number[] };
  services: number[];
  changePct: { [k in MetricKey]: number };
  latest: { [k in MetricKey]: number };
  anomalies: string[];
}

/** Median absolute deviation — robust to the few extreme GPs in the district. */
function robustZ(values: number[]) {
  const med = median(values);
  const mad = median(values.map((v) => Math.abs(v - med)));
  const scale = mad > 0 ? mad * 1.4826 : 0;
  return (v: number) => (scale > 0 ? (v - med) / scale : 0);
}

function GpMonthlyPage() {
  const { filters } = useFilters();
  const [metric, setMetric] = useState<MetricKey>("kwh");
  const [focusGp, setFocusGp] = useState<string>("");

  const matches = (r: Rec) =>
    (!filters.division || r.division === filters.division) &&
    (!filters.subdivision || r.subdivision === filters.subdivision) &&
    (!filters.section || r.section === filters.section) &&
    (!filters.mandal || r.mandal === filters.mandal) &&
    (!filters.gp || r.gp === filters.gp) &&
    (!filters.serviceType || r.subCat === filters.serviceType);

  const monthRows = useMemo(
    () => MONTHS.map((m) => ({ month: m, rows: m.records.filter(matches) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filters],
  );

  const series = useMemo<GpSeries[]>(() => {
    const map = new Map<string, GpSeries>();
    monthRows.forEach(({ rows }, mi) => {
      const byGp = new Map<string, Rec[]>();
      rows.forEach((r) => {
        const list = byGp.get(r.gp) ?? [];
        list.push(r);
        byGp.set(r.gp, list);
      });
      byGp.forEach((list, gp) => {
        let entry = map.get(gp);
        if (!entry) {
          entry = {
            gp,
            mandal: list[0].mandal,
            values: {
              kwh: Array(MONTHS.length).fill(0),
              bill: Array(MONTHS.length).fill(0),
              due: Array(MONTHS.length).fill(0),
              arrears: Array(MONTHS.length).fill(0),
            },
            services: Array(MONTHS.length).fill(0),
            changePct: { kwh: 0, bill: 0, due: 0, arrears: 0 },
            latest: { kwh: 0, bill: 0, due: 0, arrears: 0 },
            anomalies: [],
          };
          map.set(gp, entry);
        }
        const agg = aggregate(gp, list);
        entry.values.kwh[mi] = agg.kwh;
        entry.values.bill[mi] = agg.bill;
        entry.values.due[mi] = agg.due;
        entry.values.arrears[mi] = agg.arrears;
        entry.services[mi] = agg.services;
      });
    });

    const list = Array.from(map.values());
    const last = MONTHS.length - 1;
    list.forEach((s) => {
      METRICS.forEach(({ key }) => {
        const prev = s.values[key][last - 1] ?? 0;
        const curr = s.values[key][last] ?? 0;
        s.latest[key] = curr;
        s.changePct[key] = prev > 0 ? ((curr - prev) / prev) * 100 : curr > 0 ? 100 : 0;
      });
    });

    // Anomaly detection: robust z-score on the month-on-month % change of each metric
    METRICS.forEach(({ key, label, inverse }) => {
      const z = robustZ(list.map((s) => s.changePct[key]));
      list.forEach((s) => {
        const score = z(s.changePct[key]);
        if (Math.abs(score) < 2.5 || Math.abs(s.changePct[key]) < 15) return;
        const dir = s.changePct[key] > 0 ? "spike" : "drop";
        const bad = inverse ? s.changePct[key] > 0 : dir === "spike";
        s.anomalies.push(
          `${label} ${dir} of ${pct(Math.abs(s.changePct[key]), 0)} (${score > 0 ? "+" : "−"}${Math.abs(score).toFixed(1)}σ vs district)${bad ? "" : ""}`,
        );
      });
    });
    list.forEach((s) => {
      const prevUnits = s.values.kwh[last - 1] ?? 0;
      if (prevUnits > 0 && s.values.kwh[last] === 0)
        s.anomalies.push("Zero units recorded after consumption last month — check meters");
      if ((s.services[last - 1] ?? 0) !== s.services[last])
        s.anomalies.push(
          `Service count changed from ${s.services[last - 1] ?? 0} to ${s.services[last]}`,
        );
    });

    return list.sort((a, b) => b.latest[metric] - a.latest[metric]);
  }, [monthRows, metric]);

  const activeMetric = METRICS.find((m) => m.key === metric)!;

  const districtTrend = useMemo(
    () =>
      monthRows.map(({ month, rows }) => {
        const agg = aggregate("all", rows);
        return {
          name: month.label,
          kwh: Math.round(agg.kwh),
          bill: Math.round(agg.bill),
          due: Math.round(agg.due),
          arrears: Math.round(agg.arrears),
        };
      }),
    [monthRows],
  );

  const topGps = useMemo(() => series.slice(0, 6).map((s) => s.gp), [series]);
  const topTrend = useMemo(
    () =>
      MONTHS.map((m, i) => {
        const point: { [k: string]: string | number } = { name: m.label };
        topGps.forEach((gp) => {
          const s = series.find((x) => x.gp === gp);
          point[gp] = Math.round(s?.values[metric][i] ?? 0);
        });
        return point;
      }),
    [series, topGps, metric],
  );

  const selectedGp = focusGp || series[0]?.gp || "";
  const focus = series.find((s) => s.gp === selectedGp) ?? null;
  const focusTrend = useMemo(
    () =>
      MONTHS.map((m, i) => ({
        name: m.label,
        kwh: Math.round(focus?.values.kwh[i] ?? 0),
        bill: Math.round(focus?.values.bill[i] ?? 0),
        due: Math.round(focus?.values.due[i] ?? 0),
        arrears: Math.round(focus?.values.arrears[i] ?? 0),
      })),
    [focus],
  );

  const anomalies = series.filter((s) => s.anomalies.length);
  const risers = series.filter((s) => s.changePct.due > 0).length;
  const biggestUp = [...series].sort((a, b) => b.changePct[metric] - a.changePct[metric])[0];
  const biggestDown = [...series].sort((a, b) => a.changePct[metric] - b.changePct[metric])[0];

  const last = MONTHS.length - 1;

  const columns: Column<GpSeries>[] = [
    { key: "gp", header: "Gram Panchayat", value: (r) => r.gp },
    { key: "mandal", header: "Mandal", value: (r) => r.mandal },
    ...MONTHS.flatMap<Column<GpSeries>>((m, i) => [
      {
        key: `${m.id}-${metric}`,
        header: `${m.label}`,
        align: "right",
        value: (r) => Math.round(r.values[metric][i]),
        render: (r) => activeMetric.format(r.values[metric][i]),
      },
    ]),
    {
      key: "change",
      header: "Change",
      align: "right",
      value: (r) => Math.round(r.changePct[metric] * 10) / 10,
      render: (r) => {
        const up = r.changePct[metric] > 0;
        const bad = activeMetric.inverse ? up : false;
        return (
          <span className={up ? (bad ? "text-destructive" : "text-warning") : r.changePct[metric] < 0 ? "text-success" : "text-muted-foreground"}>
            {up ? "▲" : r.changePct[metric] < 0 ? "▼" : "="} {Math.abs(r.changePct[metric]).toFixed(1)}%
          </span>
        );
      },
    },
    {
      key: "anomaly",
      header: "Anomaly",
      value: (r) => r.anomalies.length,
      render: (r) =>
        r.anomalies.length ? (
          <Badge className="border-0 bg-destructive/15 text-destructive">{r.anomalies.length} flag{r.anomalies.length > 1 ? "s" : ""}</Badge>
        ) : (
          <Badge className="border-0 bg-success/15 text-success">Normal</Badge>
        ),
    },
  ];

  const exportRows = () =>
    downloadCsv(
      "gp-monthly-trends.csv",
      ["Gram Panchayat", "Mandal", ...MONTHS.flatMap((m) => METRICS.map((x) => `${m.label} ${x.label}`)), "Anomalies"],
      series.map((s) => [
        s.gp,
        s.mandal,
        ...MONTHS.flatMap((_, i) => METRICS.map((x) => Math.round(s.values[x.key][i]))),
        s.anomalies.join(" | "),
      ]),
    );

  return (
    <div className="space-y-5">
      <PageHeader
        title="GP Monthly Trends"
        subtitle={`Units, bill, dues and arrears for every Gram Panchayat across ${MONTHS.map((m) => m.label).join(" → ")}`}
        action={
          <Button variant="outline" size="sm" onClick={exportRows}>
            Export CSV
          </Button>
        }
      />
      <LocationFilter />

      <Card className="glass-card flex flex-wrap items-center gap-3 p-3">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Metric</span>
        <Select value={metric} onValueChange={(v) => setMetric(v as MetricKey)}>
          <SelectTrigger className="h-9 w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {METRICS.map((m) => (
              <SelectItem key={m.key} value={m.key}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Focus GP</span>
        <Select value={selectedGp} onValueChange={setFocusGp}>
          <SelectTrigger className="h-9 w-64">
            <SelectValue placeholder="Select a Gram Panchayat" />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {series.map((s) => (
              <SelectItem key={s.gp} value={s.gp}>
                {s.gp}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Card>

      <KpiGrid>
        <KpiCard index={0} label="Gram Panchayats tracked" value={num(series.length)} icon={Building2} />
        <KpiCard
          index={1}
          label="Anomalies detected"
          value={num(anomalies.length)}
          sub="GPs with at least one flag"
          icon={AlertTriangle}
          tone="destructive"
        />
        <KpiCard
          index={2}
          label="GPs with rising dues"
          value={num(risers)}
          sub={`vs ${MONTHS[last - 1]?.label ?? "previous month"}`}
          icon={TrendingUp}
          tone="warning"
        />
        <KpiCard
          index={3}
          label={`Biggest ${activeMetric.label.toLowerCase()} swing`}
          value={biggestUp ? `${biggestUp.changePct[metric] > 0 ? "+" : ""}${biggestUp.changePct[metric].toFixed(0)}%` : "—"}
          sub={biggestUp?.gp}
          icon={TrendingDown}
          tone="info"
        />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={`District trend — ${activeMetric.label}`}
          description="Total across the current selection, month on month"
        >
          <LineTrend
            data={districtTrend}
            series={[{ key: metric, label: activeMetric.label }]}
            valueFormatter={activeMetric.format}
          />
        </ChartCard>
        <ChartCard title="Top Gram Panchayats" description={`${activeMetric.label} trend for the six largest GPs`}>
          <LineTrend
            data={topTrend}
            series={topGps.map((gp) => ({ key: gp, label: gp }))}
            valueFormatter={activeMetric.format}
          />
        </ChartCard>
      </div>

      <ChartCard
        title={`${selectedGp || "Gram Panchayat"} — all metrics`}
        description="Units, bill, dues and arrears trend for the selected Gram Panchayat"
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <LineTrend data={focusTrend} series={[{ key: "kwh", label: "Units (kWh)" }]} valueFormatter={compactNum} height={280} />
          <LineTrend
            data={focusTrend}
            series={[
              { key: "bill", label: "Current bill" },
              { key: "due", label: "Total due" },
              { key: "arrears", label: "Arrears" },
            ]}
            valueFormatter={compactInr}
            height={280}
          />
        </div>
        {focus?.anomalies.length ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {focus.anomalies.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            No statistical anomalies detected for this Gram Panchayat this month.
          </p>
        )}
      </ChartCard>

      <Card className="glass-card p-5">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-destructive/10 text-destructive">
            <AlertTriangle className="size-4" />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold">Detected anomalies</h2>
            <p className="text-xs text-muted-foreground">
              Flagged when a GP's month-on-month movement is more than 2.5 robust standard deviations from the district
              median movement (median absolute deviation basis), or when meters stop recording.
            </p>
          </div>
        </div>
        {anomalies.length ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {anomalies.slice(0, 12).map((s) => (
              <button
                key={s.gp}
                type="button"
                onClick={() => setFocusGp(s.gp)}
                className="rounded-lg border p-3 text-left transition-colors hover:bg-muted/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-medium">{s.gp}</p>
                  <Badge variant="secondary" className="shrink-0">{s.mandal}</Badge>
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                  {s.anomalies.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No anomalies in the current selection.</p>
        )}
      </Card>

      <ChartCard
        title={`Gram Panchayat month-on-month — ${activeMetric.label}`}
        description="Sortable, searchable and exportable comparison across billing months"
        action={
          <Badge variant="secondary" className="gap-1">
            <CalendarRange className="size-3" /> {MONTHS.length} months
          </Badge>
        }
      >
        <DataTable
          rows={series}
          columns={columns}
          pageSize={12}
          exportName={`gp-monthly-${metric}`}
          onRowClick={(r) => setFocusGp(r.gp)}
        />
      </ChartCard>

      {biggestDown ? (
        <p className="text-xs text-muted-foreground">
          Largest decline: {biggestDown.gp} at {biggestDown.changePct[metric].toFixed(1)}% ({activeMetric.format(biggestDown.latest[metric])} this month).
        </p>
      ) : null}
    </div>
  );
}
