import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ComposedChart,
  Pie,
  PieChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";

export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const tooltipStyle = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: "0.6rem",
    color: "var(--popover-foreground)",
    fontSize: "12px",
  },
  labelStyle: { color: "var(--muted-foreground)", fontSize: "11px" },
} as const;

const axisProps = {
  stroke: "var(--muted-foreground)",
  fontSize: 11,
  tickLine: false,
  axisLine: false,
} as const;

export function HorizontalBars({
  data,
  valueFormatter,
  height = 320,
  onSelect,
  color = "var(--chart-1)",
}: {
  data: { name: string; value: number }[];
  valueFormatter?: (n: number) => string;
  height?: number;
  onSelect?: (name: string) => void;
  color?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid horizontal={false} stroke="var(--border)" />
        <XAxis type="number" {...axisProps} tickFormatter={(v) => valueFormatter?.(v as number) ?? String(v)} />
        <YAxis type="category" dataKey="name" width={120} {...axisProps} />
        <Tooltip {...tooltipStyle} formatter={(v) => valueFormatter?.(v as number) ?? String(v)} cursor={{ fill: "var(--muted)" }} />
        <Bar
          dataKey="value"
          radius={[0, 6, 6, 0]}
          fill={color}
          onClick={(d: unknown) => onSelect?.((d as { name: string }).name)}
          cursor={onSelect ? "pointer" : undefined}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ColumnBars({
  data,
  valueFormatter,
  height = 300,
  onSelect,
  keys = [{ key: "value", color: "var(--chart-1)", label: "Value" }],
  stacked = false,
}: {
  data: Record<string, string | number>[];
  valueFormatter?: (n: number) => string;
  height?: number;
  onSelect?: (name: string) => void;
  keys?: { key: string; color: string; label: string }[];
  stacked?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ left: 4, right: 8 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="name" {...axisProps} interval={0} angle={-25} textAnchor="end" height={60} />
        <YAxis {...axisProps} tickFormatter={(v) => valueFormatter?.(v as number) ?? String(v)} />
        <Tooltip {...tooltipStyle} formatter={(v) => valueFormatter?.(v as number) ?? String(v)} cursor={{ fill: "var(--muted)" }} />
        {keys.length > 1 ? <Legend wrapperStyle={{ fontSize: 11 }} /> : null}
        {keys.map((k) => (
          <Bar
            key={k.key}
            dataKey={k.key}
            name={k.label}
            stackId={stacked ? "a" : undefined}
            radius={stacked ? 0 : [6, 6, 0, 0]}
            fill={k.color}
            onClick={(d: unknown) => onSelect?.((d as { name: string }).name)}
            cursor={onSelect ? "pointer" : undefined}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DonutChart({
  data,
  valueFormatter,
  height = 280,
}: {
  data: { name: string; value: number }[];
  valueFormatter?: (n: number) => string;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="82%" paddingAngle={3}>
          {data.map((_, i) => (
            <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} stroke="var(--card)" />
          ))}
        </Pie>
        <Tooltip {...tooltipStyle} formatter={(v) => valueFormatter?.(v as number) ?? String(v)} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function ScatterPlot({
  data,
  xLabel,
  yLabel,
  height = 320,
  xFormatter,
  yFormatter,
}: {
  data: { x: number; y: number; z?: number; name: string }[];
  xLabel: string;
  yLabel: string;
  height?: number;
  xFormatter?: (n: number) => string;
  yFormatter?: (n: number) => string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ScatterChart margin={{ left: 4, right: 12, bottom: 16 }}>
        <CartesianGrid stroke="var(--border)" />
        <XAxis
          type="number"
          dataKey="x"
          name={xLabel}
          {...axisProps}
          tickFormatter={(v) => xFormatter?.(v as number) ?? String(v)}
          label={{ value: xLabel, position: "insideBottom", offset: -10, fontSize: 11, fill: "var(--muted-foreground)" }}
        />
        <YAxis
          type="number"
          dataKey="y"
          name={yLabel}
          {...axisProps}
          tickFormatter={(v) => yFormatter?.(v as number) ?? String(v)}
        />
        <ZAxis type="number" dataKey="z" range={[40, 420]} />
        <Tooltip
          {...tooltipStyle}
          cursor={{ strokeDasharray: "3 3" }}
          formatter={(v, n) => [String(v), String(n)]}
          labelFormatter={() => ""}
        />
        <Scatter data={data} fill="var(--chart-1)" fillOpacity={0.65} />
      </ScatterChart>
    </ResponsiveContainer>
  );
}

export function TreemapChart({
  data,
  height = 320,
}: {
  data: { name: string; size: number }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <Treemap data={data} dataKey="size" stroke="var(--card)" fill="var(--chart-1)" isAnimationActive>
        <Tooltip {...tooltipStyle} />
      </Treemap>
    </ResponsiveContainer>
  );
}

export function GaugeChart({ value, max = 1, label }: { value: number; max?: number; label: string }) {
  const pctValue = Math.max(0, Math.min(100, (value / max) * 100));
  const color = pctValue >= 95 ? "var(--chart-2)" : pctValue >= 85 ? "var(--chart-3)" : "var(--chart-4)";
  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={190}>
        <RadialBarChart
          innerRadius="72%"
          outerRadius="100%"
          data={[{ name: label, value: pctValue, fill: color }]}
          startAngle={210}
          endAngle={-30}
        >
          <RadialBar background dataKey="value" cornerRadius={12} />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-3xl font-bold">{value.toFixed(2)}</span>
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}

export function ComboChart({
  data,
  barKey,
  lineKey,
  barLabel,
  lineLabel,
  height = 320,
}: {
  data: Record<string, string | number>[];
  barKey: string;
  lineKey: string;
  barLabel: string;
  lineLabel: string;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ left: 4, right: 8 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="name" {...axisProps} interval={0} angle={-25} textAnchor="end" height={60} />
        <YAxis yAxisId="left" {...axisProps} />
        <YAxis yAxisId="right" orientation="right" {...axisProps} />
        <Tooltip {...tooltipStyle} cursor={{ fill: "var(--muted)" }} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Bar yAxisId="left" dataKey={barKey} name={barLabel} fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
        <Line yAxisId="right" dataKey={lineKey} name={lineLabel} stroke="var(--chart-3)" strokeWidth={2} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function HeatGrid({
  data,
  formatter,
}: {
  data: { name: string; value: number }[];
  formatter?: (n: number) => string;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {data.map((d) => {
        const ratio = d.value / max;
        return (
          <div
            key={d.name}
            className="rounded-lg border p-3"
            style={{ background: `color-mix(in oklab, var(--chart-1) ${Math.round(ratio * 78)}%, transparent)` }}
          >
            <p className="truncate text-xs font-medium">{d.name}</p>
            <p className="mt-1 font-display text-sm font-bold">{formatter?.(d.value) ?? d.value}</p>
          </div>
        );
      })}
    </div>
  );
}

export function LineTrend({
  data,
  series,
  height = 320,
  valueFormatter,
}: {
  data: Record<string, string | number>[];
  series: { key: string; label: string; color?: string }[];
  height?: number;
  valueFormatter?: (n: number) => string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ left: 4, right: 12 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="name" {...axisProps} />
        <YAxis {...axisProps} tickFormatter={valueFormatter ? (v: number) => valueFormatter(v) : undefined} />
        <Tooltip
          {...tooltipStyle}
          formatter={valueFormatter ? (v: number | string) => valueFormatter(Number(v)) : undefined}
        />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {series.map((s, i) => (
          <Line
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.label}
            stroke={s.color ?? CHART_COLORS[i % CHART_COLORS.length]}
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
