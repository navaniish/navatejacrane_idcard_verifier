import Link from "next/link";
import { auditLogQuerySchema } from "@navateja/validation";
import { AppShell } from "@/components/AppShell";
import { queryAuditLogs } from "@/lib/audit";
import { requireServerUser } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireServerUser(["ADMIN"]);
  const raw = await searchParams;
  const parsed = auditLogQuerySchema.safeParse({
    actor: typeof raw.actor === "string" ? raw.actor : "",
    action: typeof raw.action === "string" ? raw.action : "",
    target: typeof raw.target === "string" ? raw.target : "",
    outcome: typeof raw.outcome === "string" ? raw.outcome : "",
    from: typeof raw.from === "string" ? raw.from : "",
    to: typeof raw.to === "string" ? raw.to : "",
    page: typeof raw.page === "string" ? raw.page : 1,
    pageSize: 25,
  });

  const filters = parsed.success
    ? parsed.data
    : { actor: "", action: "", target: "", outcome: "", from: "", to: "", page: 1, pageSize: 25 };

  const data = await queryAuditLogs(filters);
  const totalPages = Math.max(1, Math.ceil(data.total / filters.pageSize));

  return (
    <AppShell user={user}>
      <h1 style={{ margin: "0 0 0.25rem 0", fontSize: "1.55rem" }}>Audit Log</h1>
      <p style={{ margin: "0 0 1.25rem 0", color: "#4B5563", fontSize: "0.92rem" }}>
        Append-only record of administrative actions ({data.total} matching entries).
      </p>

      <search className="card" style={{ marginBottom: "1.25rem" }}>
        <form method="GET" action="/audit-logs" className="filter-grid">
          <div className="field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="actor">Actor</label>
            <input id="actor" name="actor" className="input" defaultValue={filters.actor} placeholder="Email or name" />
          </div>
          <div className="field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="action">Action</label>
            <input id="action" name="action" className="input" defaultValue={filters.action} placeholder="e.g. DRIVER_REVOKED" />
          </div>
          <div className="field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="target">Target ID / Type</label>
            <input id="target" name="target" className="input" defaultValue={filters.target} placeholder="DRIVER or UUID" />
          </div>
          <div className="field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="outcome">Outcome</label>
            <select id="outcome" name="outcome" className="select" defaultValue={filters.outcome}>
              <option value="">All</option>
              <option value="SUCCESS">SUCCESS</option>
              <option value="FAILURE">FAILURE</option>
            </select>
          </div>
          <div className="field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="from">From Date</label>
            <input id="from" name="from" type="date" className="input" defaultValue={filters.from} />
          </div>
          <div className="field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="to">To Date</label>
            <input id="to" name="to" type="date" className="input" defaultValue={filters.to} />
          </div>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="submit" className="btn btn-steel" style={{ flex: 1 }}>
              Filter
            </button>
            <Link href="/audit-logs" className="btn btn-secondary">
              Reset
            </Link>
          </div>
        </form>
      </search>

      {data.items.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "2rem" }}>
          <h2 style={{ margin: "0 0 0.35rem 0", fontSize: "1.1rem" }}>No Audit Records</h2>
          <p style={{ margin: 0, color: "#4B5563" }}>No audit events match the selected filters.</p>
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-labelledby="audit-caption" className="table-wrapper">
          <table className="data-table responsive-cards-table">
            <caption id="audit-caption">Administrative Audit Trail</caption>
            <thead>
              <tr>
                <th scope="col">Timestamp</th>
                <th scope="col">Action</th>
                <th scope="col">Actor</th>
                <th scope="col">Target</th>
                <th scope="col">Summary</th>
                <th scope="col">Request ID</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{new Date(row.createdAt).toLocaleString("en-GB")}</th>
                  <td data-label="Action" style={{ fontWeight: 700 }}>{row.action}</td>
                  <td data-label="Actor">{row.actorEmail || "Anonymous / System"}</td>
                  <td data-label="Target">
                    {row.targetType}: <code>{row.targetId.slice(0, 14)}</code>
                  </td>
                  <td data-label="Summary">
                    <code style={{ fontSize: "0.78rem" }}>
                      {row.afterState ? JSON.stringify(row.afterState).slice(0, 90) : "—"}
                    </code>
                  </td>
                  <td data-label="Request ID">
                    <code style={{ fontSize: "0.75rem" }}>{row.requestId.slice(0, 8)}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <nav aria-label="Audit pagination" style={{ display: "flex", justifyContent: "space-between", marginTop: "1rem" }}>
          <span style={{ fontSize: "0.86rem", color: "#4B5563" }}>
            Page {filters.page} of {totalPages}
          </span>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {filters.page > 1 && (
              <Link href={`/audit-logs?page=${filters.page - 1}`} className="btn btn-secondary btn-sm">
                Previous
              </Link>
            )}
            {filters.page < totalPages && (
              <Link href={`/audit-logs?page=${filters.page + 1}`} className="btn btn-secondary btn-sm">
                Next
              </Link>
            )}
          </div>
        </nav>
      )}
    </AppShell>
  );
}
