import { AppShell } from "@/components/AppShell";
import { AdminUsersClient } from "@/components/AdminUsersClient";
import { dbQuery } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { getFirebaseAdminServices } from "@/lib/firebase-admin";
import { requireServerUser } from "@/lib/server-auth";
import type { UserRole } from "@navateja/validation";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const user = await requireServerUser(["ADMIN"]);

  let initialUsers: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
    isActive: boolean;
    lastLoginAt: string | null;
  }[] = [];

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
        role: d.role as UserRole,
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
      role: u.role,
      isActive: u.is_active,
      lastLoginAt: u.last_login_at ? new Date(u.last_login_at).toISOString() : null,
    }));
  }

  return (
    <AppShell user={user}>
      <h1 className="page-title">Admin Users</h1>
      <p style={{ margin: "0 0 1.25rem 0", color: "#4B5563", fontSize: "0.92rem" }}>
        Manage authorised NAVATEJA CRANES portal and Android companion admin accounts.
      </p>
      <AdminUsersClient currentUserId={user.id} initialUsers={initialUsers} />
    </AppShell>
  );
}
