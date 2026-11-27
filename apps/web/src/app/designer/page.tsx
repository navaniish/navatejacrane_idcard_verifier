import { AppShell } from "@/components/AppShell";
import { IdCardDesigner } from "@/components/designer/IdCardDesigner";
import { getDriverById } from "@/lib/drivers";
import { requireServerUser } from "@/lib/server-auth";
import { readDriverPhotoDataUrl } from "@/lib/storage";
import type { DriverTemplateSeed } from "@/lib/designer/types";

export const dynamic = "force-dynamic";

export default async function DesignerPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireServerUser(["ADMIN"]);
  const raw = await searchParams;
  const driverId = typeof raw.driverId === "string" ? raw.driverId : null;

  let seed: DriverTemplateSeed | undefined;
  if (driverId) {
    const found = await getDriverById(driverId);
    if (found) {
      const photoDataUrl = await readDriverPhotoDataUrl(found.photoObjectKey);
      seed = {
        id: found.detail.id,
        fullName: found.detail.fullName,
        employeeNumber: found.detail.employeeNumber,
        driverNumber: found.detail.driverNumber,
        bloodGroup: found.detail.bloodGroup,
        mobileNumber: found.detail.mobileNumber,
        category: found.detail.category,
        workLocation: found.detail.workLocation,
        vendorContactName: found.detail.emergencyContactName,
        vendorContactPhone: found.detail.emergencyContactPhone,
        photoDataUrl,
        verificationUrl: found.detail.verificationUrl,
      };
    }
  }

  return (
    <AppShell user={user}>
      <IdCardDesigner initialSeed={seed} />
    </AppShell>
  );
}
