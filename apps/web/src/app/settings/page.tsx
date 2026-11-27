import { AppShell } from "@/components/AppShell";
import { SettingsClient } from "@/components/SettingsClient";
import { requireServerUser } from "@/lib/server-auth";
import { getSystemSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireServerUser();
  const settings = await getSystemSettings();

  return (
    <AppShell user={user}>
      <h1 style={{ margin: "0 0 0.25rem 0", fontSize: "1.55rem" }}>System Settings</h1>
      <p style={{ margin: "0 0 1.25rem 0", color: "#4B5563", fontSize: "0.92rem" }}>
        Configure NAVATEJA CRANES branding display, driver numbering, privacy policies, and retention windows.
      </p>
      <SettingsClient initialSettings={settings} userRole={user.role} />
    </AppShell>
  );
}
