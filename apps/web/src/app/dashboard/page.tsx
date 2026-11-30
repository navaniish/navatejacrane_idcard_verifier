import Link from "next/link";
import { ArrowRight, QrCode, ShieldCheck, UserPlus, UsersRound } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { getDashboardSummary } from "@/lib/drivers";
import { requireServerUser } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ forbidden?: string }>;
}) {
  const user = await requireServerUser();
  const summary = await getDashboardSummary();
  const sp = await searchParams;
  const canEdit = user.role === "ADMIN" || user.role === "OPERATOR";

  const metrics = [
    { label: "Total Drivers", value: summary.counts.total, accent: "#0B4A6F" },
    { label: "Active Valid", value: summary.counts.active, accent: "#065F46" },
    { label: "Expired", value: summary.counts.expired, accent: "#92400E" },
    {
      label: "Revoked / Deactivated",
      value: summary.counts.revoked + summary.counts.deactivated,
      accent: "#991B1B",
    },
  ];

  return (
    <AppShell user={user}>
      {sp.forbidden === "1" && (
        <div
          role="alert"
          style={{
            background: "#FFFBEB",
            border: "1px solid #F59E0B",
            color: "#92400E",
            borderRadius: "0.6rem",
            padding: "0.75rem 1rem",
            marginBottom: "1rem",
            fontWeight: 600,
          }}
        >
          Your account role ({user.role}) does not have permission for that page.
        </div>
      )}

      <div className="page-header-row">
        <div>
          <h1 className="page-title">Driver Verification Dashboard</h1>
          <p style={{ margin: 0, color: "#4B5563", fontSize: "0.92rem" }}>
            Signed in as <strong>{user.fullName}</strong> ({user.role}) &bull; White-Theme Brand Portal
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem" }}>
          <Link href="/drivers" className="btn btn-secondary">
            <UsersRound size={17} aria-hidden="true" />
            <span>Browse Drivers</span>
          </Link>
          {canEdit && (
            <Link href="/drivers/new" className="btn btn-primary">
              <UserPlus size={17} aria-hidden="true" />
              <span>Add EV Driver</span>
            </Link>
          )}
        </div>
      </div>

      {/* Metrics */}
      <section aria-label="Driver totals" className="responsive-grid-metrics">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="card"
            style={{
              borderTop: `4px solid ${m.accent}`,
              display: "flex",
              flexDirection: "column",
              gap: "0.25rem",
            }}
          >
            <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "#4B5563", textTransform: "uppercase" }}>
              {m.label}
            </span>
            <span style={{ fontSize: "2rem", fontWeight: 800, color: "#1F2937", lineHeight: 1.1 }}>
              {m.value}
            </span>
          </div>
        ))}
      </section>

      <div className="responsive-grid-2">
        {/* Recent Admin Activity */}
        <section className="card">
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "0.5rem",
              marginBottom: "1rem",
            }}
          >
            <h2 style={{ margin: 0, fontSize: "1.08rem", display: "flex", alignItems: "center", gap: "0.45rem" }}>
              <ShieldCheck size={18} color="#0B4A6F" aria-hidden="true" />
              Recent Administrative Activity
            </h2>
            {canEdit && (
              <Link href="/audit-logs" style={{ fontSize: "0.84rem", fontWeight: 600, whiteSpace: "nowrap" }}>
                View all <ArrowRight size={14} style={{ verticalAlign: "middle" }} aria-hidden="true" />
              </Link>
            )}
          </div>

          {summary.recentChanges.length === 0 ? (
            <p style={{ color: "#4B5563", fontSize: "0.9rem" }}>No administrative activity recorded yet.</p>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.65rem" }}>
              {summary.recentChanges.map((item) => (
                <li key={item.id} className="activity-item">
                  <div style={{ flex: "1 1 180px" }}>
                    <div style={{ fontSize: "0.86rem", fontWeight: 700, color: "#1F2937", overflowWrap: "anywhere" }}>
                      {item.action}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#4B5563", overflowWrap: "anywhere" }}>
                      {item.actorEmail || "System"} &bull; {item.targetType}
                    </div>
                  </div>
                  <time style={{ fontSize: "0.75rem", color: "#4B5563", whiteSpace: "nowrap" }}>
                    {new Date(item.createdAt).toLocaleString("en-GB")}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Public Verifications */}
        <section className="card">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "1rem",
            }}
          >
            <h2 style={{ margin: 0, fontSize: "1.08rem", display: "flex", alignItems: "center", gap: "0.45rem" }}>
              <QrCode size={18} color="#0B4A6F" aria-hidden="true" />
              Recent QR Verification Scans
            </h2>
          </div>

          {summary.recentVerifications.length === 0 ? (
            <p style={{ color: "#4B5563", fontSize: "0.9rem" }}>No QR verification scans recorded yet.</p>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.65rem" }}>
              {summary.recentVerifications.map((ev) => (
                <li key={ev.id} className="activity-item">
                  <StatusBadge
                    status={
                      ev.result === "VALID"
                        ? "ACTIVE"
                        : ev.result === "EXPIRED"
                          ? "EXPIRED"
                          : ev.result === "REVOKED"
                            ? "REVOKED"
                            : "INVALID"
                    }
                    labelOverride={ev.result}
                  />
                  <span
                    style={{
                      fontSize: "0.76rem",
                      color: "#4B5563",
                      flex: "1 1 120px",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {ev.userAgentSummary || "Scanner client"}
                  </span>
                  <time style={{ fontSize: "0.75rem", color: "#4B5563", whiteSpace: "nowrap" }}>
                    {new Date(ev.createdAt).toLocaleString("en-GB")}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
