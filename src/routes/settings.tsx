import { createFileRoute, Link } from "@tanstack/react-router";
import { Moon, RotateCcw, Star, Sun } from "lucide-react";
import { PageHeader } from "@/components/chart-card";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useFilters } from "@/lib/filter-store";
import { DISTRICT } from "@/lib/data";
import { num } from "@/lib/analytics";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings — GP Electricity Analytics" },
      {
        name: "description",
        content: "Manage appearance, saved Gram Panchayat favourites, filter defaults and review dataset information.",
      },
      { property: "og:title", content: "Settings" },
      { property: "og:description", content: "Appearance, favourites and dataset details for the analytics dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { theme, toggleTheme, favourites, toggleFavourite, filters, reset, setFilter, month } = useFilters();
  const records = month.records;

  const activeFilters = Object.entries(filters).filter(([k, v]) => v && k !== "view") as [string, string][];

  return (
    <div className="space-y-5">
      <PageHeader title="Settings" subtitle="Appearance, saved favourites and dataset information" />

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">Appearance</h2>
        <div className="mt-3 flex items-center justify-between gap-4 rounded-lg border p-3">
          <div className="flex items-center gap-3">
            <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
              {theme === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />}
            </span>
            <div>
              <p className="text-sm font-medium">Dark mode</p>
              <p className="text-xs text-muted-foreground">Switch between the light and dark government theme.</p>
            </div>
          </div>
          <Switch checked={theme === "dark"} onCheckedChange={toggleTheme} aria-label="Toggle dark mode" />
        </div>
      </Card>

      <Card className="glass-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">Saved Gram Panchayats</h2>
          <Badge variant="secondary">{favourites.length} saved</Badge>
        </div>
        {favourites.length ? (
          <ul className="mt-3 space-y-2">
            {favourites.map((f) => (
              <li key={f} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <Link
                  to="/gram-panchayat"
                  onClick={() => setFilter({ gp: f })}
                  className="flex min-w-0 items-center gap-2 text-sm font-medium hover:underline"
                >
                  <Star className="size-4 shrink-0 fill-current text-primary" />
                  <span className="truncate">{f}</span>
                </Link>
                <Button variant="ghost" size="sm" onClick={() => toggleFavourite(f)}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            No Gram Panchayats saved yet. Use the bookmark button in the location filter to save one for quick access.
          </p>
        )}
      </Card>

      <Card className="glass-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">Active Filters</h2>
          <Button variant="outline" size="sm" onClick={reset}>
            <RotateCcw className="mr-2 size-4" /> Reset all filters
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {activeFilters.length ? (
            activeFilters.map(([k, v]) => (
              <Badge key={k} variant="secondary" className="capitalize">
                {k}: {v}
              </Badge>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">No filters applied — showing the entire district.</p>
          )}
        </div>
      </Card>

      <Card className="glass-card p-5">
        <h2 className="font-display text-lg font-semibold">Dataset</h2>
        <Separator className="my-3" />
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["District", DISTRICT],
            ["Billing month", month.label],
            ["Service connections", num(records.length)],
            ["Gram Panchayats", num(new Set(records.map((r) => r.gp)).size)],
            ["Mandals", num(new Set(records.map((r) => r.mandal)).size)],
            ["Sections", num(new Set(records.map((r) => r.section)).size)],
            ["Water works", num(records.filter((r) => r.subCat === "WW").length)],
            ["Street lights", num(records.filter((r) => r.subCat === "SL").length)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border p-3">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
              <dd className="mt-1 font-display text-lg font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-muted-foreground">
          Data is sourced from the monthly TGNPDCL Gram Panchayat billing extract for the Bodhan ERO and is stored locally
          with the application. Preferences and favourites are saved in this browser only.
        </p>
      </Card>
    </div>
  );
}
