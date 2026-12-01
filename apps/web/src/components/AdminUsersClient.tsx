"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { USER_ROLES, type UserRole } from "@navateja/validation";
import { Eye, EyeOff, UserPlus } from "lucide-react";

export interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
}

const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  ADMIN: "Full access (drivers, cards, settings, audit logs & user roles)",
  OPERATOR: "Driver & card operations (create/edit drivers, upload photos, export cards)",
  VIEWER: "Read-only access (view drivers & verify QR codes)",
};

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
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>("OPERATOR");
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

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
        body: JSON.stringify({ email, fullName, password, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data?.error?.message || "Failed to grant email access." });
      } else {
        setUsers((prev) => [...prev, data.user]);
        setEmail("");
        setFullName("");
        setPassword("");
        setRole("OPERATOR");
        setFeedback({ kind: "success", text: `Granted ${data.user.role} access to ${data.user.email}.` });
        router.refresh();
      }
    } catch {
      setFeedback({ kind: "error", text: "Network error while creating user." });
    } finally {
      setBusy(false);
    }
  }

  async function updateUser(u: AdminUserRow, patch: { role?: UserRole; isActive?: boolean }) {
    setFeedback(null);
    setUpdatingId(u.id);
    try {
      const res = await fetch(`/api/admin-users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data?.error?.message || "Update failed." });
        return;
      }
      setUsers((prev) => prev.map((item) => (item.id === u.id ? data.user : item)));
      setFeedback({
        kind: "success",
        text: `Updated ${u.email} (${data.user.role}, ${data.user.isActive ? "Active" : "Disabled"}).`,
      });
      router.refresh();
    } catch {
      setFeedback({ kind: "error", text: "Network error while updating user." });
    } finally {
      setUpdatingId(null);
    }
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
        <h2 style={{ margin: "0 0 0.35rem 0", fontSize: "1.12rem" }}>
          Grant Role-Based Access to Another Email
        </h2>
        <p style={{ margin: "0 0 1rem 0", fontSize: "0.85rem", color: "#4B5563" }}>
          Add a team email and assign its access role. The account will be provisioned for portal &amp; mobile login.
        </p>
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
            <label htmlFor="admin-email">Email Address</label>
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
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label htmlFor="admin-password">Temporary Password (10+ chars)</label>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ minHeight: "28px", padding: "0.1rem 0.55rem", fontSize: "0.78rem" }}
                aria-pressed={showPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                <span>{showPassword ? "Hide" : "Show"}</span>
              </button>
            </div>
            <input
              id="admin-password"
              type={showPassword ? "text" : "password"}
              className="input"
              required
              minLength={10}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="admin-role">Access Role</label>
            <select
              id="admin-role"
              className="input"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <span className="field-hint">{ROLE_DESCRIPTIONS[role]}</span>
          </div>
        </div>
        <button type="submit" disabled={busy} className="btn btn-primary">
          <UserPlus size={16} aria-hidden="true" />
          <span>{busy ? "Granting Access..." : "Add Email Access"}</span>
        </button>
      </form>

      <div tabIndex={0} role="region" aria-labelledby="users-caption" className="table-wrapper">
        <table className="data-table responsive-cards-table">
          <caption id="users-caption">Authorised Emails &amp; Roles</caption>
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
            {users.map((u) => {
              const isSelf = u.id === currentUserId;
              const isRowBusy = updatingId === u.id;
              return (
                <tr key={u.id}>
                  <th scope="row">{u.fullName}</th>
                  <td data-label="Email">{u.email}</td>
                  <td data-label="Role">
                    {isSelf ? (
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
                        {u.role} (You)
                      </span>
                    ) : (
                      <select
                        aria-label={`Role for ${u.email}`}
                        className="input"
                        style={{ minWidth: "120px", padding: "0.25rem 0.5rem", fontSize: "0.82rem" }}
                        value={u.role}
                        disabled={isRowBusy}
                        onChange={(e) => updateUser(u, { role: e.target.value as UserRole })}
                      >
                        {USER_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td data-label="Status">{u.isActive ? "Active" : "Disabled"}</td>
                  <td data-label="Last Login" suppressHydrationWarning>
                    {u.lastLoginAt
                      ? new Date(u.lastLoginAt).toLocaleString("en-GB", { timeZone: "Asia/Kolkata" })
                      : "Never"}
                  </td>
                  <td data-label="Action">
                    {!isSelf && (
                      <button
                        type="button"
                        disabled={isRowBusy}
                        className={u.isActive ? "btn btn-danger btn-sm" : "btn btn-secondary btn-sm"}
                        onClick={() => updateUser(u, { isActive: !u.isActive })}
                      >
                        {u.isActive ? "Disable" : "Enable"}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
