import { motion } from "framer-motion";
import { type LucideIcon } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { type Delta } from "@/lib/analytics";

export interface KpiCardProps {
  label: string;
  value: string;
  sub?: string;
  icon?: LucideIcon;
  tone?: "primary" | "success" | "warning" | "destructive" | "info";
  to?: string;
  index?: number;
  onClick?: () => void;
  delta?: Delta;
  deltaFormat?: (n: number) => string;
  /** true when an increase is a bad thing (dues, arrears) */
  deltaInverse?: boolean;
  deltaLabel?: string;
}

const toneMap = {
  primary: "text-primary bg-primary/10",
  success: "text-success bg-success/10",
  warning: "text-warning bg-warning/15",
  destructive: "text-destructive bg-destructive/10",
  info: "text-info bg-info/10",
};

export function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "primary",
  to,
  index = 0,
  onClick,
  delta,
  deltaFormat = (n) => n.toLocaleString("en-IN", { maximumFractionDigits: 0 }),
  deltaInverse = false,
  deltaLabel,
}: KpiCardProps) {
  const good = delta ? (deltaInverse ? delta.change < 0 : delta.change > 0) : false;
  const body = (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.035, 0.4), duration: 0.35, ease: "easeOut" }}
      whileHover={{ y: -3 }}
      className="kpi-surface group h-full rounded-xl p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        {Icon ? (
          <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", toneMap[tone])}>
            <Icon className="size-4" />
          </span>
        ) : null}
      </div>
      <p className="mt-3 truncate font-display text-2xl font-semibold">{value}</p>
      {sub ? <p className="mt-1 truncate text-xs text-muted-foreground">{sub}</p> : null}
      {delta && delta.change !== 0 ? (
        <p
          className={cn(
            "mt-1 truncate text-xs font-medium",
            good ? "text-success" : "text-destructive",
          )}
        >
          {delta.change > 0 ? "▲" : "▼"} {deltaFormat(Math.abs(delta.change))} ({Math.abs(delta.pct).toFixed(1)}%)
          {deltaLabel ? <span className="font-normal text-muted-foreground"> {deltaLabel}</span> : null}
        </p>
      ) : null}
    </motion.div>
  );

  if (to) {
    return (
      <Link to={to} className="block h-full">
        {body}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="block h-full w-full text-left">
        {body}
      </button>
    );
  }
  return body;
}

export function KpiGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">{children}</div>;
}
