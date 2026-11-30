import Link from "next/link";
import { FileDown, QrCode, Search, UserPlus } from "lucide-react";
import { DRIVER_STATUSES, driverListQuerySchema } from "@navateja/validation";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { listDrivers } from "@/lib/drivers";
import { requireServerUser } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export default async function DriversListPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireServerUser();
  const raw = await searchParams;
  const parsed = driverListQuerySchema.safeParse({
    search: typeof raw.search === "string" ? raw.search : "",
    status: typeof raw.status === "string" ? raw.status : "ALL",
    page: typeof raw.page === "string" ? raw.page : 1,
    pageSize: 15,
  });

  const query = parsed.success
    ? parsed.data
    : { search: "", status: "ALL" as const, page: 1, pageSize: 15 };

  const result = await listDrivers(query);
  const totalPages = Math.max(1, Math.ceil(result.total / query.pageSize));
  const canEdit = user.role === "ADMIN" || user.role === "OPERATOR";

  return (
    <AppShell user={user}>
      <div className="page-header-row">
        <div>
          <h1 className="page-title">EV Car Drivers</h1>
          <p style={{ margin: 0, color: "#4B5563", fontSize: "0.9rem" }}>
            Search by driver name, employee/ID number, or driver number ({result.total} total matching).
          </p>
        </div>

        {canEdit && (
          <Link href="/drivers/new" className="btn btn-primary">
            <QrCode size={17} aria-hidden="true" />
            <span>Generate Driver QR</span>
          </Link>
        )}
      </div>

      <search className="card" style={{ marginBottom: "1.25rem" }}>
        <form method="GET" action="/drivers" className="filter-grid">
          <div className="field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="search">Search Name / Employee / Driver No.</label>
            <input
              id="search"
              name="search"
              type="search"
              className="input"
              defaultValue={query.search}
              placeholder="e.g. 01 or NT-EV-001"
              spellCheck={false}
            />
          </div>

          <div className="field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="status">Status Filter</label>
            <select id="status" name="status" className="select" defaultValue={query.status}>
              <option value="ALL">All Statuses</option>
              {DRIVER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="submit" className="btn btn-steel" style={{ flex: 1 }}>
              <Search size={16} aria-hidden="true" />
              <span>Apply Filter</span>
            </button>
            <Link href="/drivers" className="btn btn-secondary">
              Reset
            </Link>
          </div>
        </form>
      </search>

      {result.items.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "2.5rem 1rem" }}>
          <h2 style={{ margin: "0 0 0.4rem 0", fontSize: "1.15rem" }}>No Matching Drivers</h2>
          <p style={{ margin: "0 0 1rem 0", color: "#4B5563" }}>
            Try adjusting your search keywords or status filter.
          </p>
          {canEdit && (
            <Link href="/drivers/new" className="btn btn-primary">
              <QrCode size={16} aria-hidden="true" />
              <span>Generate First Driver QR</span>
            </Link>
          )}
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-labelledby="drivers-table-caption" className="table-wrapper">
          <table className="data-table responsive-cards-table">
            <caption id="drivers-table-caption">
              Registered NAVATEJA CRANES EV Car Drivers
            </caption>
            <thead>
              <tr>
                <th scope="col">Driver</th>
                <th scope="col">Driver No.</th>
                <th scope="col">Employee / ID No.</th>
                <th scope="col">Blood Group</th>
                <th scope="col">Valid Until</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((d) => (
                <tr key={d.id}>
                  <th scope="row">
                    <Link href={`/drivers/${d.id}`} style={{ fontWeight: 700, textDecoration: "none" }}>
                      {d.fullName}
                    </Link>
                  </th>
                  <td data-label="Driver No.">{d.driverNumber}</td>
                  <td data-label="Employee / ID No.">{d.employeeNumber}</td>
                  <td data-label="Blood Group">{d.bloodGroup}</td>
                  <td data-label="Valid Until">
                    {new Date(d.validUntil).toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td data-label="Status">
                    <StatusBadge status={d.effectiveStatus} />
                  </td>
                  <td data-label="Actions">
                    <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                      <Link href={`/drivers/${d.id}`} className="btn btn-secondary btn-sm">
                        Open
                      </Link>
                      <a
                        href={`/api/drivers/${d.id}/card.pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                      >
                        <FileDown size={14} aria-hidden="true" />
                        <span>CR80 PDF</span>
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <nav
          aria-label="Pagination"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginTop: "1rem",
          }}
        >
          <span style={{ fontSize: "0.86rem", color: "#4B5563" }}>
            Page {query.page} of {totalPages}
          </span>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {query.page > 1 && (
              <Link
                href={`/drivers?search=${encodeURIComponent(query.search)}&status=${query.status}&page=${query.page - 1}`}
                className="btn btn-secondary btn-sm"
              >
                Previous
              </Link>
            )}
            {query.page < totalPages && (
              <Link
                href={`/drivers?search=${encodeURIComponent(query.search)}&status=${query.status}&page=${query.page + 1}`}
                className="btn btn-secondary btn-sm"
              >
                Next
              </Link>
            )}
          </div>
        </nav>
      )}
    </AppShell>
  );
}
