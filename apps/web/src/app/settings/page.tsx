import { AppShell } from "@/components/AppShell";
import { AdminUsersClient, type AdminUserRow } from "@/components/AdminUsersClient";
import { SettingsClient } from "@/components/SettingsClient";
import { dbQuery } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { getFirebaseAdminServices } from "@/lib/firebase-admin";
import { requireServerUser } from "@/lib/server-auth";
import { getSystemSettings } from "@/lib/settings";
import { USER_ROLES, type UserRole } from "@navateja/validation";

export const dynamic = "force-dynamic";

function normalizeRole(raw: unknown): UserRole {
  return typeof raw === "string" && (USER_ROLES as readonly string[]).includes(raw)
    ? (raw as UserRole)
    : "VIEWER";
}

export default async function SettingsPage() {
  const user = await requireServerUser();
  const settings = await getSystemSettings();

  let initialUsers: AdminUserRow[] = [];
  if (user.role === "ADMIN") {
    if (getEnv().dataBackend === "firestore") {
      const snap = await getFirebaseAdminServices()
        .firestore.collection("users")
        .orderBy("createdAt", "asc")
        .get();
      initialUsers = snap.docs.map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          email: String(d.email),
          fullName: String(d.fullName),
          role: normalizeRole(d.role),
          isActive: Boolean(d.isActive),
          lastLoginAt: d.lastLoginAt ? String(d.lastLoginAt) : null,
        };
      });
    } else {
      const res = await dbQuery<{
        id: string;
        email: string;
        full_name: string;
        role: UserRole;
        is_active: boolean;
        last_login_at: string | Date | null;
      }>(`SELECT "id", "email", "full_name", "role", "is_active", "last_login_at" FROM "users" ORDER BY "created_at" ASC`);

      initialUsers = res.rows.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.full_name,
        role: normalizeRole(u.role),
        isActive: u.is_active,
        lastLoginAt: u.last_login_at ? new Date(u.last_login_at).toISOString() : null,
      }));
    }
  }

  return (
    <AppShell user={user}>
      <h1 style={{ margin: "0 0 0.25rem 0", fontSize: "1.55rem" }}>System Settings</h1>
      <p style={{ margin: "0 0 1.25rem 0", color: "#4B5563", fontSize: "0.92rem" }}>
        Configure NAVATEJA CRANES branding display, driver numbering, privacy policies, and role-based email access.
      </p>
      <SettingsClient initialSettings={settings} userRole={user.role} />

      {user.role === "ADMIN" && (
        <section style={{ marginTop: "2rem" }} aria-labelledby="rbac-heading">
          <h2 id="rbac-heading" style={{ margin: "0 0 0.25rem 0", fontSize: "1.3rem" }}>
            Role-Based Access Control (Email Permissions)
          </h2>
          <p style={{ margin: "0 0 1rem 0", color: "#4B5563", fontSize: "0.9rem" }}>
            Grant portal and mobile access to other email addresses and manage their roles (ADMIN, OPERATOR, VIEWER).
          </p>
          <AdminUsersClient initialUsers={initialUsers} currentUserId={user.id} />
        </section>
      )}
    </AppShell>
  );
}
