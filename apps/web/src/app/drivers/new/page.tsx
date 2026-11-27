import { AppShell } from "@/components/AppShell";
import { CreateDriverForm } from "@/components/CreateDriverForm";
import { requireServerUser } from "@/lib/server-auth";
import { getSystemSettings } from "@/lib/settings";
import { formatDriverNumber } from "@navateja/validation";

export const dynamic = "force-dynamic";

export default async function NewDriverPage() {
  const user = await requireServerUser(["ADMIN"]);
  const settings = await getSystemSettings();
  const suggestedDriverNo = formatDriverNumber(
    settings.nextDriverSequence,
    settings.driverNumberPrefix,
    settings.driverNumberPadding
  );

  return (
    <AppShell user={user}>
      <div style={{ maxWidth: "740px", marginInline: "auto" }}>
        <h1 style={{ margin: "0 0 0.25rem 0", fontSize: "1.55rem" }}>Create EV Car Driver</h1>
        <p style={{ margin: "0 0 1.25rem 0", color: "#4B5563", fontSize: "0.92rem" }}>
          Creates a driver record, encrypts private contact fields, generates a non-guessable QR token, and
          stores an uploaded portrait photo privately.
        </p>

        <CreateDriverForm
          suggestedDriverNumber={suggestedDriverNo}
          defaultWorkLocation={settings.workLocation}
        />
      </div>
    </AppShell>
  );
}
