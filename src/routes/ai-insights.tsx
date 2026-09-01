import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, Sparkles, TriangleAlert } from "lucide-react";
import { ChartCard, PageHeader } from "@/components/chart-card";
import { LocationFilter } from "@/components/location-filter";
import { ServiceTable } from "@/components/service-table";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useFilters } from "@/lib/filter-store";
import { buildInsights, type Insight } from "@/lib/insights";
import { compactInr, compactNum, downloadCsv, num } from "@/lib/analytics";
import { DISTRICT } from "@/lib/data";

export const Route = createFileRoute("/ai-insights")({
  head: () => ({
    meta: [
      { title: "AI Insights — GP Electricity Analytics" },
      {
        name: "description",
        content:
          "Automatically generated narrative insights, anomalies and recommended actions for Gram Panchayat electricity operations.",
      },
      { property: "og:title", content: "AI Insights" },
      { property: "og:description", content: "Machine-generated findings and recommended actions for GP electricity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AiInsightsPage,
});

const toneStyles: { [k in Insight["tone"]]: { wrap: string; icon: typeof Info } } = {
  info: { wrap: "bg-info/10 text-info", icon: Info },
  success: { wrap: "bg-success/10 text-success", icon: CheckCircle2 },
  warning: { wrap: "bg-warning/15 text-warning", icon: TriangleAlert },
  destructive: { wrap: "bg-destructive/10 text-destructive", icon: AlertTriangle },
};

function AiInsightsPage() {
  const { filtered, prevFiltered, month, prevMonth } = useFilters();
  const data = useMemo(
    () => buildInsights(filtered, prevFiltered, prevMonth?.label ?? ""),
    [filtered, prevFiltered, prevMonth],
  );

  const exportInsights = () =>
    downloadCsv(
      "ai-insights.csv",
      ["Title", "Detail", "Severity"],
      data.insights.map((i) => [i.title, i.detail, i.tone]),
    );

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI Insights"
        subtitle={`Automated findings for ${DISTRICT} · Billing month ${month.label}`}
        action={
          <Button variant="outline" size="sm" onClick={exportInsights}>
            Export insights
          </Button>
        }
      />
      <LocationFilter />

      <Card className="glass-card p-5">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="size-4" />
          </span>
          <h2 className="font-display text-lg font-semibold">Generated Narrative</h2>
        </div>
        <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">
          {data.narrative.split("\n\n").map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {data.insights.map((insight, i) => {
          const tone = toneStyles[insight.tone];
          const Icon = tone.icon;
          return (
            <motion.div
              key={insight.title}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.04, 0.4), duration: 0.35 }}
            >
              <Card className="glass-card h-full p-4">
                <div className="flex items-start gap-3">
                  <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tone.wrap}`}>
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium">{insight.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{insight.detail}</p>
                  </div>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">Recommended Action Plan</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            Issue recovery notices to the Gram Panchayats carrying the highest outstanding dues — total exposure is{" "}
            {compactInr(data.stats.due)} including {compactInr(data.stats.arrears)} of arrears.
          </li>
          <li>
            Depute field teams to physically verify the {num(data.inspection.length)} service connections consuming well
            above their peer group.
          </li>
          <li>
            Sanction capacitor correction and motor maintenance where the power factor is below 0.85; the current average
            is {data.stats.avgPf.toFixed(2)}.
          </li>
          <li>
            Review the {num(data.criticalServices.length)} High and Critical risk services and prepare a consolidated
            energy audit for the top consuming sites ({compactNum(data.stats.kwh)} kWh total).
          </li>
          <li>Plan LED retrofits and solar pumping at the highest consuming street light and water works installations.</li>
        </ol>
      </Card>

      <ChartCard title="High & Critical Risk Services" description="Services flagged by the AI risk engine">
        <ServiceTable rows={data.criticalServices.map((c) => c.r)} exportName="ai-flagged-services" />
      </ChartCard>
    </div>
  );
}
