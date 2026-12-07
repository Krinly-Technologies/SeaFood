import { Banknote, Clock3, Fish, Scissors } from "lucide-react";

// Four real, operational claims — not marketing copy for a feature that
// doesn't exist. Each maps to a feature actually shipped: COD is the only
// payment method (see CLAUDE.md), delivery is slot-based, every product can
// be cut to preference, and the catalogue is sourced same-day. Lucide icons
// only, by design — no generated badge imagery (see ASSET_MANIFEST.md).
const BADGES = [
  { icon: Banknote, label: "Cash on Delivery" },
  { icon: Clock3, label: "Slot-based delivery" },
  { icon: Scissors, label: "Cleaned to order" },
  { icon: Fish, label: "Sourced same-day" },
] as const;

export default function TrustBadges({ className = "" }: { className?: string }) {
  return (
    <div
      className={`grid grid-cols-2 gap-3 rounded-2xl border border-ink/10 bg-surface p-4 sm:grid-cols-4 ${className}`}
    >
      {BADGES.map(({ icon: Icon, label }) => (
        <div key={label} className="flex items-center gap-2.5">
          <Icon className="size-5 shrink-0 text-gold" strokeWidth={1.75} aria-hidden="true" />
          <span className="text-xs font-medium text-ink/80 sm:text-sm">{label}</span>
        </div>
      ))}
    </div>
  );
}
