import { AlertTriangle, Ban, CheckCircle2, Clock3 } from "lucide-react";
import { STATUS_TOKENS } from "@navateja/ui";
import type { DriverStatus } from "@navateja/validation";

export function StatusBadge({
  status,
  labelOverride,
}: {
  status: DriverStatus | "INVALID";
  labelOverride?: string;
}) {
  const token = STATUS_TOKENS[status] || STATUS_TOKENS.INVALID;
  const Icon =
    status === "ACTIVE"
      ? CheckCircle2
      : status === "EXPIRED"
        ? Clock3
        : status === "REVOKED" || status === "DEACTIVATED"
          ? Ban
          : AlertTriangle;

  return (
    <span
      className="status-pill"
      style={{
        backgroundColor: token.bg,
        color: token.text,
        borderColor: token.border,
      }}
    >
      <Icon size={14} aria-hidden="true" />
      <span>{labelOverride || token.badgeText}</span>
    </span>
  );
}
