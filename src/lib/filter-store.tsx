import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_MONTH_ID, monthById, previousMonth, type MonthMeta, type Record } from "@/lib/data";

export type ViewLevel = "district" | "division" | "section" | "mandal" | "gp";

export interface FilterState {
  division: string | null;
  subdivision: string | null;
  section: string | null;
  mandal: string | null;
  gp: string | null;
  serviceType: string | null;
  view: ViewLevel;
  month: string;
}

const EMPTY: FilterState = {
  division: null,
  subdivision: null,
  section: null,
  mandal: null,
  gp: null,
  serviceType: null,
  view: "district",
  month: DEFAULT_MONTH_ID,
};

const KEY = "gp-electricity-filters";
const FAV_KEY = "gp-electricity-favourites";
const THEME_KEY = "gp-electricity-theme";

interface Ctx {
  filters: FilterState;
  setFilter: (patch: Partial<FilterState>) => void;
  reset: () => void;
  filtered: Record[];
  prevFiltered: Record[];
  month: MonthMeta;
  prevMonth: MonthMeta | null;
  favourites: string[];
  toggleFavourite: (gp: string) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
}

const FilterContext = createContext<Ctx | null>(null);

export function FilterProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<FilterState>(EMPTY);
  const [favourites, setFavourites] = useState<string[]>([]);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) setFilters({ ...EMPTY, ...JSON.parse(saved) });
      const favs = localStorage.getItem(FAV_KEY);
      if (favs) setFavourites(JSON.parse(favs));
      const t = (localStorage.getItem(THEME_KEY) as "light" | "dark") ?? "light";
      setTheme(t);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const persist = useCallback((next: FilterState) => {
    setFilters(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, []);

  const setFilter = useCallback(
    (patch: Partial<FilterState>) => {
      setFilters((prev) => {
        const next = { ...prev, ...patch };
        if (patch.division !== undefined) {
          next.subdivision = null;
          next.section = null;
          next.mandal = null;
          next.gp = null;
        }
        if (patch.subdivision !== undefined) {
          next.section = null;
          next.mandal = null;
          next.gp = null;
        }
        if (patch.section !== undefined) {
          next.mandal = null;
          next.gp = null;
        }
        if (patch.mandal !== undefined) next.gp = null;
        if (patch.gp) next.view = "gp";
        else if (patch.mandal) next.view = "mandal";
        try {
          localStorage.setItem(KEY, JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      });
    },
    [],
  );

  const reset = useCallback(() => persist(EMPTY), [persist]);

  const toggleFavourite = useCallback((gp: string) => {
    setFavourites((prev) => {
      const next = prev.includes(gp) ? prev.filter((g) => g !== gp) : [...prev, gp];
      try {
        localStorage.setItem(FAV_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((t) => {
      const next = t === "light" ? "dark" : "light";
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const month = useMemo(() => monthById(filters.month), [filters.month]);
  const prevMonth = useMemo(() => previousMonth(month.id), [month]);

  const match = useCallback(
    (rows: Record[]) =>
      rows.filter(
        (r) =>
          (!filters.division || r.division === filters.division) &&
          (!filters.subdivision || r.subdivision === filters.subdivision) &&
          (!filters.section || r.section === filters.section) &&
          (!filters.mandal || r.mandal === filters.mandal) &&
          (!filters.gp || r.gp === filters.gp) &&
          (!filters.serviceType || r.subCat === filters.serviceType),
      ),
    [filters],
  );

  const filtered = useMemo(() => match(month.records), [match, month]);
  const prevFiltered = useMemo(() => (prevMonth ? match(prevMonth.records) : []), [match, prevMonth]);

  const value = useMemo(
    () => ({
      filters,
      setFilter,
      reset,
      filtered,
      prevFiltered,
      month,
      prevMonth,
      favourites,
      toggleFavourite,
      theme,
      toggleTheme,
    }),
    [filters, setFilter, reset, filtered, prevFiltered, month, prevMonth, favourites, toggleFavourite, theme, toggleTheme],
  );

  return <FilterContext.Provider value={value}>{children}</FilterContext.Provider>;
}

export function useFilters() {
  const ctx = useContext(FilterContext);
  if (!ctx) throw new Error("useFilters must be used inside FilterProvider");
  return ctx;
}
