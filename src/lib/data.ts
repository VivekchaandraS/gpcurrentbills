import july from "@/data/records-2026-07.json";
import august from "@/data/records-2026-08.json";

export interface Record {
  scno: string;
  uscno: string;
  circle: string;
  division: string;
  subdivision: string;
  section: string;
  mandal: string;
  gp: string;
  name: string;
  address: string;
  billMonth: string;
  cat: string;
  subCat: string;
  load: number;
  phase: number;
  meterStatus: string;
  kwh: number;
  kvah: number;
  rmd: number;
  pf: number;
  bill: number;
  arrears: number;
  total: number;
  due: number;
  ecCharge: number;
  fixCharge: number;
  lpSurcharge: number;
}

interface RawFile {
  columns: string[];
  month: string;
  rows: unknown[][];
}

function parse(raw: RawFile): Record[] {
  return raw.rows.map((r) => {
    const o = {} as Record;
    raw.columns.forEach((c, i) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (o as any)[c] = r[i];
    });
    return o;
  });
}

export interface MonthMeta {
  id: string;
  label: string;
  records: Record[];
}

export const MONTHS: MonthMeta[] = [
  { id: "2026-07", label: (july as RawFile).month, records: parse(july as RawFile) },
  { id: "2026-08", label: (august as RawFile).month, records: parse(august as RawFile) },
];

export const LATEST_MONTH = MONTHS[MONTHS.length - 1];
export const DEFAULT_MONTH_ID = LATEST_MONTH.id;

export const ALL_MONTHS_ID = "all";

function buildAllMonths(): MonthMeta {
  const byService = new Map<string, Record>();
  MONTHS.forEach((m) => {
    m.records.forEach((r) => {
      const prev = byService.get(r.scno);
      if (!prev) {
        byService.set(r.scno, { ...r, billMonth: "ALL" });
        return;
      }
      byService.set(r.scno, {
        ...r,
        billMonth: "ALL",
        kwh: prev.kwh + r.kwh,
        kvah: prev.kvah + r.kvah,
        bill: prev.bill + r.bill,
        ecCharge: prev.ecCharge + r.ecCharge,
        fixCharge: prev.fixCharge + r.fixCharge,
        lpSurcharge: prev.lpSurcharge + r.lpSurcharge,
        rmd: Math.max(prev.rmd, r.rmd),
        pf:
          prev.kwh + r.kwh > 0
            ? (prev.pf * prev.kwh + r.pf * r.kwh) / (prev.kwh + r.kwh)
            : Math.max(prev.pf, r.pf),
      });
    });
  });
  return {
    id: ALL_MONTHS_ID,
    label: `All Months (${MONTHS.map((m) => m.label).join(" + ")})`,
    records: Array.from(byService.values()),
  };
}

export const ALL_MONTHS: MonthMeta = buildAllMonths();

export function monthById(id: string): MonthMeta {
  if (id === ALL_MONTHS_ID) return ALL_MONTHS;
  return MONTHS.find((m) => m.id === id) ?? LATEST_MONTH;
}

export function previousMonth(id: string): MonthMeta | null {
  if (id === ALL_MONTHS_ID) return null;
  const i = MONTHS.findIndex((m) => m.id === id);
  return i > 0 ? MONTHS[i - 1] : null;
}

export const records: Record[] = LATEST_MONTH.records;

export const BILL_MONTH = LATEST_MONTH.label;

export const SERVICE_TYPES: { code: string; label: string }[] = [
  { code: "WW", label: "Water Works" },
  { code: "SL", label: "Street Lights" },
];

export function serviceTypeLabel(code: string) {
  return SERVICE_TYPES.find((s) => s.code === code)?.label ?? code;
}

export const METER_STATUS = new Map<string, string>([
  ["1", "Normal"],
  ["2", "Stuck"],
  ["3", "No Reading"],
  ["4", "Defective"],
  ["9", "Locked"],
  ["11", "Burnt"],
  ["12", "Bypassed"],
]);

export function meterStatusLabel(code: string) {
  return METER_STATUS.get(code) ?? `Code ${code}`;
}

export const uniq = (values: string[]) => Array.from(new Set(values)).sort();

export const hierarchy = {
  divisions: uniq(records.map((r) => r.division)),
  subdivisionsOf: (division?: string | null) =>
    uniq(records.filter((r) => !division || r.division === division).map((r) => r.subdivision)),
  sectionsOf: (subdivision?: string | null) =>
    uniq(records.filter((r) => !subdivision || r.subdivision === subdivision).map((r) => r.section)),
  mandalsOf: (section?: string | null) =>
    uniq(records.filter((r) => !section || r.section === section).map((r) => r.mandal)),
  gpsOf: (mandal?: string | null) =>
    uniq(records.filter((r) => !mandal || r.mandal === mandal).map((r) => r.gp)),
};

export const DISTRICT = "Nizamabad District";
