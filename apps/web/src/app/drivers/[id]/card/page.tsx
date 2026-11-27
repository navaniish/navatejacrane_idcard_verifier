import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileDown, Image as ImageIcon, Printer } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Cr80CardPreview } from "@/components/Cr80CardPreview";
import { getDriverById } from "@/lib/drivers";
import { requireServerUser } from "@/lib/server-auth";
import { getSystemSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function DriverCardExportPage({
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
  const settings = await getSystemSettings();

  return (
    <AppShell user={user}>
      <div style={{ display: "grid", gap: "1.25rem" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "1rem",
          }}
        >
          <div>
            <Link
              href={`/drivers/${id}`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
                fontSize: "0.86rem",
                fontWeight: 600,
                marginBottom: "0.35rem",
              }}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Back to {found.detail.fullName}</span>
            </Link>
            <h1 style={{ margin: 0, fontSize: "1.55rem" }}>CR80 Portrait Card Softcopy Export</h1>
            <p style={{ margin: "0.2rem 0 0 0", color: "#4B5563", fontSize: "0.9rem" }}>
              Physical dimensions: <strong>53.98 mm × 85.60 mm</strong> (CR80 Portrait) &bull; Official NavaTeja
              Cranes card design with circular portrait, crane &amp; car illustration, verified QR code, and GSTIN stamp.
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem" }}>
            <Link href={`/designer?driverId=${id}`} className="btn btn-primary">
              <span>Edit in Card Studio</span>
            </Link>
            <a href={`/api/drivers/${id}/card.pdf?download=1`} className="btn btn-steel">
              <FileDown size={16} aria-hidden="true" />
              <span>Download Softcopy PDF</span>
            </a>
            <a href={`/api/drivers/${id}/card.pdf?bleed=1&download=1`} className="btn btn-steel">
              <Printer size={16} aria-hidden="true" />
              <span>Print PDF (2mm Bleed)</span>
            </a>
            <a href={`/api/drivers/${id}/card.png?side=front&download=1`} className="btn btn-secondary">
              <ImageIcon size={16} aria-hidden="true" />
              <span>Front Image (PNG)</span>
            </a>
            <a href={`/api/drivers/${id}/card.png?side=back&download=1`} className="btn btn-secondary">
              <ImageIcon size={16} aria-hidden="true" />
              <span>Back Image (PNG)</span>
            </a>
          </div>
        </div>

        <div className="card">
          <Cr80CardPreview driver={found.detail} settings={settings} />
        </div>
      </div>
    </AppShell>
  );
}
