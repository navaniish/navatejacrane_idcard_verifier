"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { SystemSettingsDto } from "@navateja/api-contract";
import type { UserRole } from "@navateja/validation";
import { Save } from "lucide-react";

export function SettingsClient({
  initialSettings,
  userRole,
}: {
  initialSettings: SystemSettingsDto;
  userRole: UserRole;
}) {
  const router = useRouter();
  const canEdit = userRole === "ADMIN";
  const [formState, setFormState] = useState(initialSettings);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!e.currentTarget.checkValidity()) {
      e.currentTarget.reportValidity();
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formState),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data?.error?.message || "Failed to save settings." });
      } else {
        setFormState(data.settings);
        setFeedback({ kind: "success", text: "System settings saved and audited." });
        router.refresh();
      }
    } catch {
      setFeedback({ kind: "error", text: "Network error while saving settings." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card" onSubmit={handleSubmit} noValidate>
      {!canEdit && (
        <div
          role="status"
          style={{
            background: "#FFFBEB",
            border: "1px solid #F59E0B",
            color: "#92400E",
            borderRadius: "0.5rem",
            padding: "0.7rem 0.9rem",
            marginBottom: "1rem",
            fontWeight: 600,
          }}
        >
          Read-only view. Only ADMIN users may modify system settings.
        </div>
      )}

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
            marginBottom: "1rem",
          }}
        >
          {feedback.text}
        </div>
      )}

      <div className="form-grid-2">
        <div className="field">
          <label htmlFor="companyName">Company Display Name</label>
          <input
            id="companyName"
            className="input"
            required
            disabled={!canEdit}
            value={formState.companyName}
            onChange={(e) => setFormState({ ...formState, companyName: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="companyTagline">Company Tagline</label>
          <input
            id="companyTagline"
            className="input"
            required
            disabled={!canEdit}
            value={formState.companyTagline}
            onChange={(e) => setFormState({ ...formState, companyTagline: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="workLocation">Default Work Location</label>
          <input
            id="workLocation"
            className="input"
            required
            disabled={!canEdit}
            value={formState.workLocation}
            onChange={(e) => setFormState({ ...formState, workLocation: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="cardTemplateVersion">CR80 Card Template Version</label>
          <input
            id="cardTemplateVersion"
            className="input"
            required
            disabled={!canEdit}
            value={formState.cardTemplateVersion}
            onChange={(e) => setFormState({ ...formState, cardTemplateVersion: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="driverNumberPrefix">Driver Number Prefix (Optional)</label>
          <input
            id="driverNumberPrefix"
            className="input"
            disabled={!canEdit}
            value={formState.driverNumberPrefix}
            onChange={(e) => setFormState({ ...formState, driverNumberPrefix: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="driverNumberPadding">Driver Number Zero Padding</label>
          <input
            id="driverNumberPadding"
            type="number"
            min={1}
            max={6}
            className="input"
            disabled={!canEdit}
            value={formState.driverNumberPadding}
            onChange={(e) => setFormState({ ...formState, driverNumberPadding: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label htmlFor="nextDriverSequence">Next Driver Sequence</label>
          <input
            id="nextDriverSequence"
            type="number"
            min={1}
            className="input"
            disabled={!canEdit}
            value={formState.nextDriverSequence}
            onChange={(e) => setFormState({ ...formState, nextDriverSequence: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label htmlFor="auditRetentionDays">Audit Log Retention (Days)</label>
          <input
            id="auditRetentionDays"
            type="number"
            min={30}
            max={3650}
            className="input"
            disabled={!canEdit}
            value={formState.auditRetentionDays}
            onChange={(e) => setFormState({ ...formState, auditRetentionDays: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label htmlFor="verificationEventRetentionDays">Verification Event Retention (Days)</label>
          <input
            id="verificationEventRetentionDays"
            type="number"
            min={30}
            max={3650}
            className="input"
            disabled={!canEdit}
            value={formState.verificationEventRetentionDays}
            onChange={(e) =>
              setFormState({ ...formState, verificationEventRetentionDays: Number(e.target.value) })
            }
          />
        </div>
        <div className="field">
          <label htmlFor="revokedTokenRetentionDays">Revoked Token Retention (Days)</label>
          <input
            id="revokedTokenRetentionDays"
            type="number"
            min={30}
            max={3650}
            className="input"
            disabled={!canEdit}
            value={formState.revokedTokenRetentionDays}
            onChange={(e) =>
              setFormState({ ...formState, revokedTokenRetentionDays: Number(e.target.value) })
            }
          />
        </div>
      </div>

      <fieldset style={{ border: "1px solid #E5E7EB", borderRadius: "0.5rem", padding: "1rem", marginBlock: "1rem" }}>
        <legend style={{ fontWeight: 700, paddingInline: "0.4rem" }}>Privacy &amp; Card Template Policies</legend>

        <div style={{ display: "grid", gap: "0.65rem" }}>
          <label style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={formState.showPhotoOnPublicVerify}
              onChange={(e) => setFormState({ ...formState, showPhotoOnPublicVerify: e.target.checked })}
            />
            <span>Display driver photograph on public QR verification page (/v/:token)</span>
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={formState.showEmergencyOnCard}
              onChange={(e) => setFormState({ ...formState, showEmergencyOnCard: e.target.checked })}
            />
            <span>Print emergency contact on physical CR80 back face</span>
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={formState.showAuthorizedSignatureBox}
              onChange={(e) =>
                setFormState({ ...formState, showAuthorizedSignatureBox: e.target.checked })
              }
            />
            <span>Reserve blank authorised signatory placeholder box on card back (no fabricated seal)</span>
          </label>
        </div>
      </fieldset>

      {canEdit && (
        <button type="submit" disabled={saving} className="btn btn-primary">
          <Save size={16} aria-hidden="true" />
          <span>{saving ? "Saving Settings..." : "Save System Settings"}</span>
        </button>
      )}
    </form>
  );
}
