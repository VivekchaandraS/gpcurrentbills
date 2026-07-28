import raw from "@/data/records.json";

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

const columns = (raw as { columns: string[] }).columns;
const rows = (raw as { rows: unknown[][] }).rows;

export const BILL_MONTH = (raw as { month: string }).month;

export const records: Record[] = rows.map((r) => {
  const o = {} as Record;
  columns.forEach((c, i) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (o as any)[c] = r[i];
  });
  return o;
});

export const SERVICE_TYPES: { code: string; label: string }[] = [
  { code: "WW", label: "Water Works" },
  { code: "SL", label: "Street Lights" },
];

export function serviceTypeLabel(code: string) {
  return SERVICE_TYPES.find((s) => s.code === code)?.label ?? code;
}

export const METER_STATUS: Record<string, string> | Map<string, string> = new Map([
  ["1", "Normal"],
  ["2", "Stuck"],
  ["3", "No Reading"],
  ["4", "Defective"],
  ["9", "Locked"],
  ["11", "Burnt"],
  ["12", "Bypassed"],
]) as Map<string, string>;

export function meterStatusLabel(code: string) {
  return (METER_STATUS as Map<string, string>).get(code) ?? `Code ${code}`;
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
