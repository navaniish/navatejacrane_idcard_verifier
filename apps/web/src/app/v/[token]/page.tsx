import { headers } from "next/headers";
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  Calendar,
  CheckCircle2,
  Clock3,
  CreditCard,
  Droplet,
  IdCard,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  User,
  Zap,
} from "lucide-react";
import { recordVerificationEvent } from "@/lib/audit";
import { verifyPublicToken } from "@/lib/drivers";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export default async function PublicVerificationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const hdrs = await headers();
  const forwarded = hdrs.get("x-forwarded-for");
  const ip = forwarded ? forwarded.split(",")[0]!.trim() : hdrs.get("x-real-ip") || "127.0.0.1";
  const ua = hdrs.get("user-agent");

  const rate = checkRateLimit(`verify:${ip}`, 30, 60 * 1000);

  if (!rate.allowed) {
    await recordVerificationEvent({
      verificationTokenId: null,
      result: "RATE_LIMITED",
      ip,
      userAgent: ua,
    });

    return (
      <VerificationShell>
        <div
          role="alert"
          style={{
            background: "#FFFBEB",
            border: "1px solid #F59E0B",
            borderRadius: "0.85rem",
            padding: "1.5rem",
            textAlign: "center",
          }}
        >
          <ShieldAlert size={42} color="#92400E" style={{ marginBottom: "0.5rem" }} aria-hidden="true" />
          <h1 style={{ margin: "0 0 0.4rem 0", fontSize: "1.3rem", color: "#92400E" }}>
            Too Many Requests
          </h1>
          <p style={{ margin: 0, color: "#4B5563", fontSize: "0.92rem" }}>
            Verification rate limit reached for this network. Please wait{" "}
            <strong>{rate.retryAfterSeconds}s</strong> and reload the page.
          </p>
        </div>
      </VerificationShell>
    );
  }

  let data;
  let serviceUnavailable = false;
  try {
    data = await verifyPublicToken({ rawToken: token, ip, userAgent: ua });
  } catch {
    serviceUnavailable = true;
  }

  if (serviceUnavailable || !data) {
    return (
      <VerificationShell>
        <div
          role="alert"
          style={{
            background: "#FEF2F2",
            border: "1px solid #EF4444",
            borderRadius: "0.85rem",
            padding: "1.5rem",
            textAlign: "center",
          }}
        >
          <AlertTriangle size={42} color="#991B1B" style={{ marginBottom: "0.5rem" }} aria-hidden="true" />
          <h1 style={{ margin: "0 0 0.4rem 0", fontSize: "1.3rem", color: "#991B1B" }}>
            Verification Unavailable
          </h1>
          <p style={{ margin: 0, color: "#4B5563", fontSize: "0.92rem" }}>
            Unable to verify this card right now. Please check connectivity and try again.
          </p>
        </div>
      </VerificationShell>
    );
  }

  const isValid = data.state === "Valid";
  const isExpired = data.state === "Expired";
  const isRevoked = data.state === "Revoked / Inactive";
  const isInvalidLink = !data.found;

  return (
    <VerificationShell companyName={data.companyName} companyTagline={data.companyTagline}>
      {/* 1. Official Status Seal Banner */}
      <div
        role="status"
        style={{
          background: isValid ? "#ECFDF5" : isExpired ? "#FFFBEB" : "#FEF2F2",
          border: `2px solid ${isValid ? "#10B981" : isExpired ? "#F59E0B" : "#EF4444"}`,
          borderRadius: "0.85rem",
          padding: "1.25rem 1rem",
          textAlign: "center",
          marginBottom: "1.25rem",
          boxShadow: isValid ? "0 4px 16px rgba(16, 185, 129, 0.12)" : undefined,
        }}
      >
        <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: "0.4rem" }}>
          {isValid ? (
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "50%",
                background: "#10B981",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFFFFF",
                boxShadow: "0 2px 8px rgba(16, 185, 129, 0.35)",
              }}
            >
              <ShieldCheck size={28} aria-hidden="true" />
            </div>
          ) : isExpired ? (
            <Clock3 size={42} color="#92400E" aria-hidden="true" />
          ) : isRevoked ? (
            <Ban size={42} color="#991B1B" aria-hidden="true" />
          ) : (
            <AlertTriangle size={42} color="#991B1B" aria-hidden="true" />
          )}
        </div>

        <h1
          style={{
            margin: "0.25rem 0 0.15rem 0",
            fontSize: "1.35rem",
            fontWeight: 800,
            color: isValid ? "#065F46" : isExpired ? "#92400E" : "#991B1B",
            letterSpacing: "0.02em",
          }}
        >
          {isValid
            ? "OFFICIALLY VERIFIED DRIVER"
            : isExpired
              ? "DRIVER CARD EXPIRED"
              : isRevoked
                ? "CARD DEACTIVATED / REVOKED"
                : "INVALID QR CODE"}
        </h1>

        <p
          style={{
            margin: 0,
            fontSize: "0.84rem",
            fontWeight: 600,
            color: isValid ? "#047857" : isExpired ? "#78350F" : "#7F1D1D",
          }}
        >
          {isValid
            ? "NAVATEJA CRANES • AUTHORISED EV CAR DRIVER"
            : isExpired
              ? "This driver identification card is no longer valid for duty."
              : isRevoked
                ? "This card has been revoked or deactivated by administration."
                : "This QR code is not recognized by NAVATEJA CRANES."}
        </p>
      </div>

      {/* 2. Driver Verified Details Card */}
      {data.found && data.driver && (
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E5E7EB",
            borderRadius: "0.85rem",
            padding: "1.25rem",
            boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
          }}
        >
          {/* Driver Photo */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: "1rem" }}>
            {data.driver.photoDataUrl ? (
              <div style={{ position: "relative" }}>
                <img
                  src={data.driver.photoDataUrl}
                  alt={`${data.driver.fullName} photograph`}
                  style={{
                    width: "128px",
                    height: "156px",
                    objectFit: "cover",
                    borderRadius: "0.75rem",
                    border: "3px solid #0B4A6F",
                    boxShadow: "0 4px 12px rgba(11, 74, 111, 0.15)",
                    display: "block",
                  }}
                />
                <span
                  style={{
                    position: "absolute",
                    bottom: "-8px",
                    left: "50%",
                    transform: "translateX(-50%)",
                    background: "#065F46",
                    color: "#FFFFFF",
                    fontSize: "0.68rem",
                    fontWeight: 700,
                    padding: "0.15rem 0.55rem",
                    borderRadius: "9999px",
                    border: "1px solid #10B981",
                    whiteSpace: "nowrap",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.25rem",
                  }}
                >
                  <BadgeCheck size={12} aria-hidden="true" />
                  VERIFIED PHOTO
                </span>
              </div>
            ) : (
              <div
                style={{
                  width: "112px",
                  height: "136px",
                  borderRadius: "0.75rem",
                  background: "#F3F4F6",
                  border: "2px dashed #CBD5E1",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#64748B",
                  gap: "0.35rem",
                }}
              >
                <User size={36} aria-hidden="true" />
                <span style={{ fontSize: "0.72rem", fontWeight: 600 }}>Driver ID</span>
              </div>
            )}

            <div style={{ marginTop: data.driver.photoDataUrl ? "1rem" : "0.75rem", textAlign: "center" }}>
              <h2
                style={{
                  margin: "0 0 0.25rem 0",
                  fontSize: "1.35rem",
                  fontWeight: 800,
                  color: "#1F2937",
                  lineHeight: 1.25,
                }}
              >
                {data.driver.fullName}
              </h2>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.3rem",
                  background: "#FFFBEB",
                  color: "#1F2937",
                  border: "1px solid #FFC107",
                  borderRadius: "9999px",
                  padding: "0.15rem 0.65rem",
                  fontSize: "0.74rem",
                  fontWeight: 700,
                }}
              >
                <Zap size={13} color="#0B4A6F" aria-hidden="true" />
                {data.driver.category}
              </span>
            </div>
          </div>

          {/* Credentials Table / Grid */}
          <div
            style={{
              display: "grid",
              gap: "0.6rem",
              background: "#F9FAFB",
              border: "1px solid #E5E7EB",
              borderRadius: "0.65rem",
              padding: "0.85rem 0.95rem",
              marginTop: "0.5rem",
            }}
          >
            <VerifiedField
              icon={<CreditCard size={15} color="#0B4A6F" aria-hidden="true" />}
              label="Driver / Card No."
              value={data.driver.driverNumber}
              highlight
            />

            {data.driver.employeeNumber && (
              <VerifiedField
                icon={<IdCard size={15} color="#0B4A6F" aria-hidden="true" />}
                label="Employee ID"
                value={data.driver.employeeNumber}
              />
            )}

            {data.driver.bloodGroup && (
              <VerifiedField
                icon={<Droplet size={15} color="#DC2626" aria-hidden="true" />}
                label="Blood Group"
                value={data.driver.bloodGroup}
              />
            )}

            <VerifiedField
              icon={<Calendar size={15} color="#0B4A6F" aria-hidden="true" />}
              label="Valid Until"
              value={new Date(data.driver.validUntil).toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
              statusText={isValid ? "ACTIVE" : "EXPIRED"}
              statusColor={isValid ? "#065F46" : "#991B1B"}
            />

            {data.driver.issuedAt && (
              <VerifiedField
                icon={<Calendar size={15} color="#64748B" aria-hidden="true" />}
                label="Issue Date"
                value={new Date(data.driver.issuedAt).toLocaleDateString("en-GB", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              />
            )}

            <VerifiedField
              icon={<MapPin size={15} color="#0B4A6F" aria-hidden="true" />}
              label="Work Location"
              value={data.driver.workLocation || "SUNAPARALLA PALLE (V), JAMMALAMADUGU (M)"}
            />
          </div>

          {/* Real-time verification confirmation note */}
          <div
            style={{
              marginTop: "0.95rem",
              padding: "0.65rem 0.85rem",
              background: "#ECFDF5",
              border: "1px solid #A7F3D0",
              borderRadius: "0.5rem",
              fontSize: "0.78rem",
              color: "#065F46",
              display: "flex",
              alignItems: "flex-start",
              gap: "0.45rem",
              lineHeight: 1.4,
            }}
          >
            <CheckCircle2 size={16} color="#059669" style={{ flexShrink: 0, marginTop: "1px" }} aria-hidden="true" />
            <span>
              <strong>Authentic NavaTeja Cranes Credential.</strong> This QR token was verified live against the central database with end-to-end cryptographic integrity.
            </span>
          </div>
        </div>
      )}

      {/* 3. Footer Metadata */}
      <p
        style={{
          marginTop: "1.1rem",
          marginBottom: 0,
          fontSize: "0.76rem",
          color: "#6B7280",
          textAlign: "center",
        }}
      >
        Verified at {new Date(data.checkedAt).toLocaleString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })} &bull; NAVATEJA CRANES System
      </p>
    </VerificationShell>
  );
}

function VerifiedField({
  icon,
  label,
  value,
  highlight,
  statusText,
  statusColor,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  highlight?: boolean;
  statusText?: string;
  statusColor?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "0.5rem",
        paddingBottom: "0.45rem",
        borderBottom: "1px solid #E5E7EB",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", minWidth: 0 }}>
        {icon}
        <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
          {label}
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
        <span
          style={{
            fontSize: highlight ? "1.05rem" : "0.92rem",
            fontWeight: highlight ? 800 : 700,
            color: "#1F2937",
          }}
        >
          {value}
        </span>
        {statusText && (
          <span
            style={{
              fontSize: "0.68rem",
              fontWeight: 800,
              padding: "0.1rem 0.4rem",
              borderRadius: "9999px",
              background: statusColor ? `${statusColor}15` : "#F3F4F6",
              color: statusColor || "#1F2937",
              border: `1px solid ${statusColor || "#CBD5E1"}`,
            }}
          >
            {statusText}
          </span>
        )}
      </div>
    </div>
  );
}

function VerificationShell({
  children,
  companyName = "NAVATEJA CRANES",
  companyTagline = "LIFTING STRENGTH. BUILDING TRUST.",
}: {
  children: React.ReactNode;
  companyName?: string;
  companyTagline?: string;
}) {
  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "#FFFFFF",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <div className="brand-accent-bar" aria-hidden="true" />
      <main
        id="main-content"
        style={{
          flex: 1,
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-start",
          padding: "1.5rem 1rem",
        }}
      >
        <div
          className="card"
          style={{
            width: "100%",
            maxWidth: "460px",
            background: "#FFFFFF",
            borderColor: "#E5E7EB",
            boxShadow: "0 10px 30px rgba(15, 23, 42, 0.08)",
            padding: "1.5rem",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              paddingBottom: "1rem",
              marginBottom: "1rem",
              borderBottom: "1px solid #E5E7EB",
            }}
          >
            <img
              src="/brand/navateja-master-cutout@3x.png"
              alt={companyName}
              style={{ width: "170px", height: "auto", marginBottom: "0.45rem" }}
            />
            <span
              style={{
                fontSize: "0.74rem",
                fontWeight: 700,
                color: "#0B4A6F",
                letterSpacing: "0.06em",
                background: "#EFF6FF",
                padding: "0.2rem 0.65rem",
                borderRadius: "9999px",
                border: "1px solid #BFDBFE",
              }}
            >
              OFFICIAL DRIVER ID VERIFICATION
            </span>
          </div>

          {children}

          <div
            style={{
              marginTop: "1.25rem",
              paddingTop: "0.85rem",
              borderTop: "1px solid #E5E7EB",
              textAlign: "center",
              fontSize: "0.74rem",
              color: "#4B5563",
            }}
          >
            <strong>{companyName}</strong> &bull; {companyTagline}
          </div>
        </div>
      </main>
    </div>
  );
}
