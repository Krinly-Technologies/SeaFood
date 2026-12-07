import { AlertTriangle, CircleAlert, CircleCheck } from "lucide-react";

import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/surfaces";

/**
 * A stat tile, not a chart: these are single headline numbers, so there is no plot
 * and no hover layer to add.
 *
 * The value wears a text token rather than a status colour — a number that turns
 * red reads as "this field is broken". Status lives in the badge beside it, which
 * always carries an icon and a word so it is never colour-alone.
 */
export default function StatTile({
  label,
  value,
  unit,
  hint,
  status,
}: {
  label: string;
  value: string | number;
  unit?: string;
  hint?: string;
  status?: { tone: "ok" | "warn" | "alert"; label: string };
}) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium tracking-wide text-text-muted uppercase">{label}</p>
        {status && <StatusBadge tone={status.tone} label={status.label} />}
      </div>

      <p className="mt-2 flex items-baseline gap-1">
        <span className="numeric text-2xl font-semibold text-text-strong">{value}</span>
        {unit && <span className="text-xs text-text-muted">{unit}</span>}
      </p>

      {hint && <p className="mt-0.5 text-xs text-text-faint">{hint}</p>}
    </div>
  );
}

const STATUS_META = {
  ok: { Icon: CircleCheck, tone: "success" as const },
  warn: { Icon: AlertTriangle, tone: "warning" as const },
  alert: { Icon: CircleAlert, tone: "danger" as const },
};

// Icon + word + colour. Readable in greyscale, in forced-colours mode, and to a
// colourblind reader.
export function StatusBadge({
  tone,
  label,
  className,
}: {
  tone: "ok" | "warn" | "alert";
  label: string;
  className?: string;
}) {
  const { Icon, tone: badgeTone } = STATUS_META[tone];

  return (
    <Badge tone={badgeTone} className={cn("shrink-0", className)}>
      <Icon className="size-3" aria-hidden />
      {label}
    </Badge>
  );
}
