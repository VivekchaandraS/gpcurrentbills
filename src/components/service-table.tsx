import { useNavigate } from "@tanstack/react-router";
import { DataTable, type Column } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { buildRiskContext, compactInr, num, serviceRisk } from "@/lib/analytics";
import { serviceTypeLabel, type Record } from "@/lib/data";
import { useMemo } from "react";

export function ServiceTable({ rows, exportName = "service-connections" }: { rows: Record[]; exportName?: string }) {
  const navigate = useNavigate();
  const ctx = useMemo(() => buildRiskContext(rows), [rows]);

  const columns: Column<Record>[] = [
    { key: "scno", header: "SC Number", value: (r) => r.scno },
    { key: "name", header: "Service", value: (r) => r.name },
    { key: "type", header: "Type", value: (r) => serviceTypeLabel(r.subCat) },
    { key: "gp", header: "Gram Panchayat", value: (r) => r.gp },
    { key: "mandal", header: "Mandal", value: (r) => r.mandal },
    { key: "load", header: "Load (kW)", align: "right", value: (r) => r.load },
    { key: "kwh", header: "Units (kWh)", align: "right", value: (r) => r.kwh, render: (r) => num(r.kwh) },
    { key: "rmd", header: "RMD", align: "right", value: (r) => r.rmd },
    { key: "pf", header: "PF", align: "right", value: (r) => r.pf, render: (r) => r.pf.toFixed(2) },
    { key: "bill", header: "Bill", align: "right", value: (r) => r.bill, render: (r) => compactInr(r.bill) },
    { key: "arrears", header: "Arrears", align: "right", value: (r) => r.arrears, render: (r) => compactInr(r.arrears) },
    { key: "due", header: "Due", align: "right", value: (r) => r.due, render: (r) => compactInr(r.due) },
    {
      key: "risk",
      header: "Risk",
      align: "right",
      value: (r) => serviceRisk(r, ctx).score,
      render: (r) => {
        const risk = serviceRisk(r, ctx);
        const variant =
          risk.band === "Critical"
            ? "bg-destructive/15 text-destructive"
            : risk.band === "High"
              ? "bg-warning/20 text-warning"
              : risk.band === "Medium"
                ? "bg-info/15 text-info"
                : "bg-success/15 text-success";
        return <Badge className={`${variant} border-0`}>{risk.score} · {risk.band}</Badge>;
      },
    },
  ];

  return (
    <DataTable
      rows={rows}
      columns={columns}
      exportName={exportName}
      pageSize={12}
      onRowClick={(r) => navigate({ to: "/service/$scno", params: { scno: r.scno } })}
    />
  );
}
