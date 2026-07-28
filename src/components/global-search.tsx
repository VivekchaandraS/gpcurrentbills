import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { records, uniq } from "@/lib/data";
import { useFilters } from "@/lib/filter-store";

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { setFilter } = useFilters();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const { mandals, gps, services } = useMemo(
    () => ({
      mandals: uniq(records.map((r) => r.mandal)),
      gps: uniq(records.map((r) => `${r.gp}|${r.mandal}`)),
      services: records.map((r) => r),
    }),
    [],
  );

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-9 w-full max-w-xs justify-start gap-2 bg-card text-muted-foreground"
      >
        <Search className="size-4" />
        <span className="truncate text-xs">Search SC No, GP, Mandal…</span>
        <kbd className="ml-auto hidden rounded border px-1 text-[10px] sm:inline">⌘K</kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Type a Mandal, Gram Panchayat or Service Connection Number…" />
        <CommandList>
          <CommandEmpty>No matches found.</CommandEmpty>
          <CommandGroup heading="Mandals">
            {mandals.map((m) => (
              <CommandItem
                key={m}
                value={`mandal ${m}`}
                onSelect={() => {
                  setFilter({ mandal: m });
                  setOpen(false);
                  navigate({ to: "/mandals" });
                }}
              >
                {m} Mandal
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Gram Panchayats">
            {gps.slice(0, 400).map((g) => {
              const [gp, mandal] = g.split("|");
              return (
                <CommandItem
                  key={g}
                  value={`gp ${gp} ${mandal}`}
                  onSelect={() => {
                    setFilter({ mandal });
                    setFilter({ gp });
                    setOpen(false);
                    navigate({ to: "/gram-panchayat" });
                  }}
                >
                  {gp} <span className="ml-2 text-xs text-muted-foreground">{mandal} Mandal</span>
                </CommandItem>
              );
            })}
          </CommandGroup>
          <CommandGroup heading="Service Connections">
            {services.slice(0, 500).map((s) => (
              <CommandItem
                key={s.scno}
                value={`sc ${s.scno} ${s.name} ${s.gp}`}
                onSelect={() => {
                  setOpen(false);
                  navigate({ to: "/service/$scno", params: { scno: s.scno } });
                }}
              >
                {s.scno} <span className="ml-2 text-xs text-muted-foreground">{s.name} · {s.gp}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
