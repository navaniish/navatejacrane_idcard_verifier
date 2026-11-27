"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { UserRole } from "@navateja/validation";
import { UserPlus } from "lucide-react";

interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
}

export function AdminUsersClient({
  initialUsers,
  currentUserId,
}: {
  initialUsers: AdminUserRow[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [users, setUsers] = useState<AdminUserRow[]>(initialUsers);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!e.currentTarget.checkValidity()) {
      e.currentTarget.reportValidity();
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin-users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, fullName, password, role: "ADMIN" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data?.error?.message || "Failed to create admin user." });
      } else {
        setUsers((prev) => [...prev, data.user]);
        setEmail("");
        setFullName("");
        setPassword("");
        setFeedback({ kind: "success", text: `Created ${data.user.email} (${data.user.role}).` });
        router.refresh();
      }
    } catch {
      setFeedback({ kind: "error", text: "Network error while creating user." });
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(u: AdminUserRow) {
    setFeedback(null);
    const res = await fetch(`/api/admin-users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ kind: "error", text: data?.error?.message || "Update failed." });
      return;
    }
    setUsers((prev) => prev.map((item) => (item.id === u.id ? data.user : item)));
    setFeedback({ kind: "success", text: `Updated ${u.email}.` });
  }

  return (
    <div style={{ display: "grid", gap: "1.5rem" }}>
      {feedback && (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          style={{
            padding: "0.75rem 1rem",
            borderRadius: "0.5rem",
            border: `1px solid ${feedback.kind === "error" ? "#EF4444" : "#10B981"}`,
            background: feedback.kind === "error" ? "#FEF2F2" : "#ECFDF5",
            color: feedback.kind === "error" ? "#991B1B" : "#065F46",
            fontWeight: 600,
          }}
        >
          {feedback.text}
        </div>
      )}

      <form className="card" onSubmit={handleCreate} noValidate>
        <h2 style={{ margin: "0 0 1rem 0", fontSize: "1.12rem" }}>Add Administrator / Viewer</h2>
        <div className="form-grid-2">
          <div className="field">
            <label htmlFor="admin-fullName">Full Name</label>
            <input
              id="admin-fullName"
              className="input"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="admin-email">Work Email</label>
            <input
              id="admin-email"
              type="email"
              className="input"
              required
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="admin-password">Temporary Password (10+ chars)</label>
            <input
              id="admin-password"
              type="password"
              className="input"
              required
              minLength={10}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="admin-role">Role</label>
            <input
              id="admin-role"
              type="text"
              className="input"
              value="ADMIN"
              readOnly
              aria-readonly="true"
            />
          </div>
        </div>
        <button type="submit" disabled={busy} className="btn btn-primary">
          <UserPlus size={16} aria-hidden="true" />
          <span>{busy ? "Creating..." : "Create Admin User"}</span>
        </button>
      </form>

      <div tabIndex={0} role="region" aria-labelledby="users-caption" className="table-wrapper">
        <table className="data-table responsive-cards-table">
          <caption id="users-caption">Authorised Portal Accounts</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Status</th>
              <th scope="col">Last Login</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <th scope="row">{u.fullName}</th>
                <td data-label="Email">{u.email}</td>
                <td data-label="Role">
                  <span
                    style={{
                      display: "inline-block",
                      background: "#EFF6FF",
                      color: "#0B4A6F",
                      border: "1px solid #BFDBFE",
                      borderRadius: "9999px",
                      padding: "0.15rem 0.65rem",
                      fontSize: "0.78rem",
                      fontWeight: 700,
                    }}
                  >
                    ADMIN
                  </span>
                </td>
                <td data-label="Status">{u.isActive ? "Active" : "Disabled"}</td>
                <td data-label="Last Login" suppressHydrationWarning>
                  {u.lastLoginAt
                    ? new Date(u.lastLoginAt).toLocaleString("en-GB", { timeZone: "Asia/Kolkata" })
                    : "Never"}
                </td>
                <td data-label="Action">
                  {u.id !== currentUserId && (
                    <button
                      type="button"
                      className={u.isActive ? "btn btn-danger btn-sm" : "btn btn-secondary btn-sm"}
                      onClick={() => toggleActive(u)}
                    >
                      {u.isActive ? "Disable" : "Enable"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
