import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { DriverDetailClient } from "@/components/DriverDetailClient";
import { queryAuditLogs } from "@/lib/audit";
import { getDriverById } from "@/lib/drivers";
import { requireServerUser } from "@/lib/server-auth";
import { getSystemSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function DriverDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireServerUser();
  const { id } = await params;
  const found = await getDriverById(id);
  if (!found) {
    notFound();
  }

  const [settings, history] = await Promise.all([
    getSystemSettings(),
    queryAuditLogs({ target: id, page: 1, pageSize: 15 }),
  ]);

  return (
    <AppShell user={user}>
      <DriverDetailClient
        initialDriver={found.detail}
        settings={settings}
        history={history.items}
        userRole={user.role}
      />
    </AppShell>
  );
}
