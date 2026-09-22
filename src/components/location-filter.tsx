import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronsUpDown, MapPin, RotateCcw, Star } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Card } from "@/components/ui/card";
import { ALL_MONTHS, MONTHS, hierarchy } from "@/lib/data";
import { useFilters, type ViewLevel } from "@/lib/filter-store";
import { cn } from "@/lib/utils";

function ComboSelect({
  label,
  value,
  options,
  onChange,
  disabled,
  placeholder,
}: {
  label: string;
  value: string | null;
  options: string[];
  onChange: (v: string | null) => void;
  disabled?: boolean;
  placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-w-0 space-y-1.5">
      <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            disabled={disabled}
            className="h-9 w-full justify-between bg-card font-normal"
          >
            <span className={cn("truncate", !value && "text-muted-foreground")}>{value ?? placeholder}</span>
            <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command>
            <CommandInput placeholder={`Search ${label}…`} />
            <CommandList>
              <CommandEmpty>No results.</CommandEmpty>
              <CommandGroup>
                <CommandItem
                  onSelect={() => {
                    onChange(null);
                    setOpen(false);
                  }}
                >
                  <Check className={cn("mr-2 size-4", value ? "opacity-0" : "opacity-100")} />
                  All
                </CommandItem>
                {options.map((o) => (
                  <CommandItem
                    key={o}
                    value={o}
                    onSelect={() => {
                      onChange(o);
                      setOpen(false);
                    }}
                  >
                    <Check className={cn("mr-2 size-4", value === o ? "opacity-100" : "opacity-0")} />
                    <span className="truncate">{o}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

const VIEWS: { key: ViewLevel; label: string }[] = [
  { key: "district", label: "District" },
  { key: "division", label: "Division" },
  { key: "section", label: "Section" },
  { key: "mandal", label: "Mandal" },
  { key: "gp", label: "Gram Panchayat" },
];

export function LocationFilter() {
  const { filters, setFilter, reset, favourites, toggleFavourite } = useFilters();

  const subdivisions = useMemo(() => hierarchy.subdivisionsOf(filters.division), [filters.division]);
  const sections = useMemo(() => hierarchy.sectionsOf(filters.subdivision), [filters.subdivision]);
  const mandals = useMemo(() => hierarchy.mandalsOf(filters.section), [filters.section]);
  const gps = useMemo(() => hierarchy.gpsOf(filters.mandal), [filters.mandal]);

  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <Card className="glass-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <MapPin className="size-4 text-primary" /> Location Filter
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {VIEWS.map((v) => (
              <Button
                key={v.key}
                size="sm"
                variant={filters.view === v.key ? "default" : "outline"}
                className="h-7 px-2.5 text-xs"
                onClick={() => setFilter({ view: v.key })}
              >
                {v.label} View
              </Button>
            ))}
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Billing Month
          </span>
          {[...MONTHS, ALL_MONTHS].map((m) => (
            <Button
              key={m.id}
              size="sm"
              variant={filters.month === m.id ? "default" : "outline"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setFilter({ month: m.id })}
            >
              {m.label}
            </Button>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
          <ComboSelect
            label="Division"
            value={filters.division}
            options={hierarchy.divisions}
            onChange={(v) => setFilter({ division: v })}
            placeholder="All Divisions"
          />
          <ComboSelect
            label="Subdivision"
            value={filters.subdivision}
            options={subdivisions}
            onChange={(v) => setFilter({ subdivision: v })}
            placeholder="All Subdivisions"
          />
          <ComboSelect
            label="Section"
            value={filters.section}
            options={sections}
            onChange={(v) => setFilter({ section: v })}
            placeholder="All Sections"
          />
          <ComboSelect
            label="Mandal"
            value={filters.mandal}
            options={mandals}
            onChange={(v) => setFilter({ mandal: v })}
            placeholder="All Mandals"
          />
          <ComboSelect
            label="Gram Panchayat"
            value={filters.gp}
            options={gps}
            onChange={(v) => setFilter({ gp: v })}
            placeholder="All Gram Panchayats"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button asChild size="sm">
            <Link to={filters.gp ? "/gram-panchayat" : "/"}>View Dashboard</Link>
          </Button>
          <Button size="sm" variant="outline" onClick={reset}>
            <RotateCcw className="mr-1 size-3.5" /> Reset Filters
          </Button>
          {filters.gp ? (
            <Button
              size="sm"
              variant={favourites.includes(filters.gp) ? "secondary" : "ghost"}
              onClick={() => toggleFavourite(filters.gp!)}
            >
              <Star
                className={cn("mr-1 size-3.5", favourites.includes(filters.gp) && "fill-warning text-warning")}
              />
              {favourites.includes(filters.gp) ? "Bookmarked" : "Bookmark GP"}
            </Button>
          ) : null}
        </div>
      </Card>
    </motion.div>
  );
}

export function LocationBreadcrumb() {
  const { filters } = useFilters();
  const parts = [
    "Home",
    filters.division,
    filters.subdivision,
    filters.section,
    filters.mandal ? `${filters.mandal} Mandal` : null,
    filters.gp,
  ].filter(Boolean) as string[];
  return (
    <nav className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      {parts.map((p, i) => (
        <span key={p + i} className="flex items-center gap-1">
          {i > 0 ? <span className="opacity-50">›</span> : null}
          <span className={cn(i === parts.length - 1 && "font-semibold text-foreground")}>{p}</span>
        </span>
      ))}
    </nav>
  );
}
