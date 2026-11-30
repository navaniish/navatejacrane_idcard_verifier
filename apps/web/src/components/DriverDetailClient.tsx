"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AuditLogEntry, DriverDetail, SystemSettingsDto } from "@navateja/api-contract";
import { BLOOD_GROUPS, type UserRole } from "@navateja/validation";
import {
  Ban,
  CheckCircle2,
  ExternalLink,
  FileDown,
  PauseCircle,
  RefreshCw,
  Save,
  UploadCloud,
} from "lucide-react";
import { Cr80CardPreview } from "./Cr80CardPreview";
import { StatusBadge } from "./StatusBadge";

interface DriverDetailClientProps {
  initialDriver: DriverDetail;
  settings: SystemSettingsDto;
  history: AuditLogEntry[];
  userRole: UserRole;
}

export function DriverDetailClient({
  initialDriver,
  settings,
  history,
  userRole,
}: DriverDetailClientProps) {
  const router = useRouter();
  const canEdit = userRole === "ADMIN" || userRole === "OPERATOR";
  const [driver, setDriver] = useState<DriverDetail>(initialDriver);

  const [fullName, setFullName] = useState(initialDriver.fullName);
  const [employeeNumber, setEmployeeNumber] = useState(initialDriver.employeeNumber);
  const [driverNumber, setDriverNumber] = useState(initialDriver.driverNumber);
  const [category, setCategory] = useState(initialDriver.category || "CAR DRIVER");
  const [bloodGroup, setBloodGroup] = useState(initialDriver.bloodGroup);
  const [mobileNumber, setMobileNumber] = useState(initialDriver.mobileNumber);
  const [validUntil, setValidUntil] = useState(initialDriver.validUntil.slice(0, 10));
  const [emergencyContactName, setEmergencyContactName] = useState(
    initialDriver.emergencyContactName
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    initialDriver.emergencyContactPhone
  );
  const [workLocation, setWorkLocation] = useState(initialDriver.workLocation);
  const [notes, setNotes] = useState(initialDriver.notes || "");

  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [modalAction, setModalAction] = useState<"rotate" | "deactivate" | "revoke" | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  function openActionDialog(action: "rotate" | "deactivate" | "revoke") {
    setModalAction(action);
    setActionReason("");
    if (dialogRef.current) {
      dialogRef.current.returnValue = "";
      dialogRef.current.showModal();
    }
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!e.currentTarget.checkValidity()) {
      e.currentTarget.reportValidity();
      return;
    }
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/drivers/${driver.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          employeeNumber,
          driverNumber,
          category: category.trim(),
          bloodGroup,
          mobileNumber,
          validUntil: new Date(`${validUntil}T23:59:59.000Z`).toISOString(),
          emergencyContactName,
          emergencyContactPhone,
          workLocation,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data?.error?.message || "Failed to update driver." });
      } else {
        setDriver(data.driver);
        setFeedback({ kind: "success", text: "Driver details saved and audited." });
        router.refresh();
      }
    } catch {
      setFeedback({ kind: "error", text: "Network error while saving driver." });
    } finally {
      setIsSaving(false);
    }
  }

  async function handlePhotoUpload(file: File | null) {
    if (!file) return;
    setFeedback(null);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch(`/api/drivers/${driver.id}/photo`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data?.error?.message || "Photo upload failed." });
        return;
      }
      const bustUrl = `${data.photoUrl}${data.photoUrl.includes("?") ? "&" : "?"}v=${Date.now()}`;
      setDriver((prev) => ({ ...prev, hasPhoto: true, photoUrl: bustUrl }));
      setFeedback({ kind: "success", text: "Driver photograph updated (EXIF stripped, stored privately)." });
      router.refresh();
    } catch {
      setFeedback({ kind: "error", text: "Unable to upload photograph." });
    }
  }

  async function executeModalAction() {
    if (!modalAction || actionReason.trim().length < 3) return;
    setActionBusy(true);
    setFeedback(null);
    const endpoint =
      modalAction === "rotate"
        ? `/api/drivers/${driver.id}/qr/rotate`
        : modalAction === "deactivate"
          ? `/api/drivers/${driver.id}/deactivate`
          : `/api/drivers/${driver.id}/revoke`;

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: actionReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data?.error?.message || "Action failed." });
      } else {
        setDriver(data.driver);
        setFeedback({
          kind: "success",
          text:
            modalAction === "rotate"
              ? "QR token rotated. Previous QR code is now invalidated."
              : modalAction === "deactivate"
                ? "Driver card deactivated."
                : "Driver card revoked.",
        });
        dialogRef.current?.close("confirmed");
        router.refresh();
      }
    } catch {
      setFeedback({ kind: "error", text: "Network error while performing action." });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleReactivate() {
    setFeedback(null);
    const res = await fetch(`/api/drivers/${driver.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "ACTIVE" }),
    });
    const data = await res.json();
    if (res.ok) {
      setDriver(data.driver);
      setFeedback({ kind: "success", text: "Driver card restored to ACTIVE status." });
      router.refresh();
    } else {
      setFeedback({ kind: "error", text: data?.error?.message || "Unable to reactivate driver." });
    }
  }

  return (
    <div style={{ display: "grid", gap: "1.5rem" }}>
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
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <h1 style={{ margin: 0, fontSize: "1.55rem" }}>{driver.fullName}</h1>
            <StatusBadge status={driver.effectiveStatus} />
          </div>
          <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.88rem", color: "#4B5563" }}>
            Driver No. <strong>{driver.driverNumber}</strong> &bull; Employee ID{" "}
            <strong>{driver.employeeNumber}</strong> &bull; Token Prefix{" "}
            <code>{driver.tokenPrefix || "none"}</code>
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem" }}>
          <Link href={`/drivers/${driver.id}/card`} className="btn btn-primary btn-sm">
            <FileDown size={15} aria-hidden="true" />
            <span>Card Export / Print PDF</span>
          </Link>
          {driver.verificationUrl && (
            <a
              href={driver.verificationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <ExternalLink size={15} aria-hidden="true" />
              <span>Test Public QR Page</span>
            </a>
          )}
        </div>
      </div>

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

      {/* CR80 White-Background Card Preview */}
      <section className="card" aria-labelledby="card-preview-heading">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "0.75rem",
            marginBottom: "1rem",
          }}
        >
          <h2 id="card-preview-heading" style={{ margin: 0, fontSize: "1.12rem" }}>
            CR80 Portrait Card Preview (White Background)
          </h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <Link href={`/designer?driverId=${driver.id}`} className="btn btn-primary btn-sm">
              <span>Edit in Card Studio</span>
            </Link>
            <a
              href={`/api/drivers/${driver.id}/card.pdf?download=1`}
              className="btn btn-steel btn-sm"
            >
              <FileDown size={15} aria-hidden="true" />
              <span>Download PDF (53.98 × 85.60 mm)</span>
            </a>
            <a
              href={`/api/drivers/${driver.id}/card.png?side=front&download=1`}
              className="btn btn-secondary btn-sm"
            >
              <span>Front PNG</span>
            </a>
            <a
              href={`/api/drivers/${driver.id}/card.png?side=back&download=1`}
              className="btn btn-secondary btn-sm"
            >
              <span>Back PNG</span>
            </a>
          </div>
        </div>

        <Cr80CardPreview driver={driver} settings={settings} />
      </section>

      {/* Edit Form + Lifecycle Controls */}
      <div className="responsive-grid-2">
        <form className="card" onSubmit={handleSave} noValidate>
          <h2 style={{ margin: "0 0 1rem 0", fontSize: "1.12rem" }}>Driver Record Details</h2>

          <div className="field">
            <label htmlFor="edit-fullName">Full Name</label>
            <input
              id="edit-fullName"
              className="input"
              required
              disabled={!canEdit}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="edit-empNo">Employee / ID No.</label>
              <input
                id="edit-empNo"
                className="input"
                required
                disabled={!canEdit}
                value={employeeNumber}
                onChange={(e) => setEmployeeNumber(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="edit-drvNo">Driver Number</label>
              <input
                id="edit-drvNo"
                className="input"
                required
                disabled={!canEdit}
                value={driverNumber}
                onChange={(e) => setDriverNumber(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="edit-blood">Blood Group</label>
              <select
                id="edit-blood"
                className="select"
                disabled={!canEdit}
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="edit-validUntil">Validity Date</label>
              <input
                id="edit-validUntil"
                type="date"
                className="input"
                required
                disabled={!canEdit}
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="edit-category">Category</label>
              <input
                id="edit-category"
                className="input"
                required
                minLength={2}
                maxLength={60}
                disabled={!canEdit}
                placeholder="e.g. CAR DRIVER"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="edit-mobile">Mobile Number (Private)</label>
              <input
                id="edit-mobile"
                type="tel"
              className="input"
              required
              disabled={!canEdit}
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
            />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="edit-emName">Emergency Contact Name</label>
              <input
                id="edit-emName"
                className="input"
                required
                disabled={!canEdit}
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="edit-emPhone">Emergency Contact Phone</label>
              <input
                id="edit-emPhone"
                type="tel"
                className="input"
                required
                disabled={!canEdit}
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="edit-loc">Work Location</label>
            <input
              id="edit-loc"
              className="input"
              required
              disabled={!canEdit}
              value={workLocation}
              onChange={(e) => setWorkLocation(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="edit-notes">Internal Notes</label>
            <textarea
              id="edit-notes"
              className="textarea"
              disabled={!canEdit}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {canEdit && (
            <button type="submit" disabled={isSaving} className="btn btn-primary">
              <Save size={16} aria-hidden="true" />
              <span>{isSaving ? "Saving..." : "Save Changes"}</span>
            </button>
          )}
        </form>

        <div style={{ display: "grid", gap: "1.25rem" }}>
          {canEdit && (
            <section className="card">
              <h2 style={{ margin: "0 0 0.75rem 0", fontSize: "1.08rem" }}>
                Photo &amp; Security Lifecycle
              </h2>

              <div style={{ display: "grid", gap: "0.75rem" }}>
                <label className="btn btn-secondary" style={{ cursor: "pointer" }}>
                  <UploadCloud size={16} aria-hidden="true" />
                  <span>Upload / Replace Photograph</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="visually-hidden"
                    onChange={(e) => {
                      handlePhotoUpload(e.target.files?.[0] || null);
                      e.target.value = "";
                    }}
                  />
                </label>

                <button
                  type="button"
                  className="btn btn-steel"
                  onClick={() => openActionDialog("rotate")}
                >
                  <RefreshCw size={16} aria-hidden="true" />
                  <span>Rotate QR Token</span>
                </button>

                {driver.storedStatus !== "DEACTIVATED" && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => openActionDialog("deactivate")}
                  >
                    <PauseCircle size={16} aria-hidden="true" />
                    <span>Deactivate Driver</span>
                  </button>
                )}

                {driver.storedStatus !== "REVOKED" && (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => openActionDialog("revoke")}
                  >
                    <Ban size={16} aria-hidden="true" />
                    <span>Revoke Card</span>
                  </button>
                )}

                {(driver.storedStatus === "DEACTIVATED" || driver.storedStatus === "REVOKED") && (
                  <button type="button" className="btn btn-primary" onClick={handleReactivate}>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>Reactivate Driver Card</span>
                  </button>
                )}
              </div>
            </section>
          )}

          <section className="card">
            <h2 style={{ margin: "0 0 0.75rem 0", fontSize: "1.08rem" }}>Change History</h2>
            {history.length === 0 ? (
              <p style={{ margin: 0, color: "#4B5563", fontSize: "0.88rem" }}>
                No audit entries found for this driver.
              </p>
            ) : (
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.55rem" }}>
                {history.map((item) => (
                  <li
                    key={item.id}
                    style={{
                      padding: "0.6rem 0.75rem",
                      background: "#F9FAFB",
                      border: "1px solid #E5E7EB",
                      borderRadius: "0.5rem",
                      fontSize: "0.82rem",
                    }}
                  >
                    <div style={{ fontWeight: 700, color: "#1F2937" }}>{item.action}</div>
                    <div style={{ color: "#4B5563" }} suppressHydrationWarning>
                      {item.actorEmail || "System"} &bull;{" "}
                      {new Date(item.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Kolkata" })}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Native <dialog> Confirmation Modal */}
      <dialog
        ref={dialogRef}
        className="app-dialog"
        aria-labelledby="lifecycle-dialog-title"
        onClose={() => {
          if (dialogRef.current) dialogRef.current.returnValue = "";
        }}
      >
        <h1 id="lifecycle-dialog-title" style={{ margin: "0 0 0.5rem 0", fontSize: "1.2rem" }}>
          {modalAction === "rotate"
            ? "Rotate QR Verification Token?"
            : modalAction === "deactivate"
              ? "Deactivate Driver Record?"
              : "Revoke Driver ID Card?"}
        </h1>
        <p style={{ margin: "0 0 1rem 0", fontSize: "0.9rem", color: "#4B5563" }}>
          {modalAction === "rotate"
            ? "This immediately invalidates the previous printed QR code and generates a fresh opaque token."
            : modalAction === "deactivate"
              ? "Public QR verification will immediately report Revoked / Inactive until reactivated."
              : "Revoking permanently marks this card invalid in public verification and audit logs."}
        </p>

        <div className="field">
          <label htmlFor="action-reason">Reason (Required for audit trail)</label>
          <input
            id="action-reason"
            className="input"
            minLength={3}
            required
            placeholder="e.g. Damaged card replacement"
            value={actionReason}
            onChange={(e) => setActionReason(e.target.value)}
          />
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.55rem", marginTop: "1rem" }}>
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            onClick={() => dialogRef.current?.close("cancel")}
          >
            Cancel
          </button>
          <button
            type="button"
            className={modalAction === "revoke" ? "btn btn-danger" : "btn btn-primary"}
            disabled={actionBusy || actionReason.trim().length < 3}
            onClick={executeModalAction}
          >
            {actionBusy ? "Processing..." : "Confirm"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
