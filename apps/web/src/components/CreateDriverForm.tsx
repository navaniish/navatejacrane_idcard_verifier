"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BLOOD_GROUPS, DEFAULT_DRIVER_CATEGORY } from "@navateja/validation";
import { UploadCloud, UserPlus } from "lucide-react";

export function CreateDriverForm({
  suggestedDriverNumber,
  defaultWorkLocation,
}: {
  suggestedDriverNumber: string;
  defaultWorkLocation: string;
}) {
  const router = useRouter();
  const oneYearLater = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [fullName, setFullName] = useState("");
  const [employeeNumber, setEmployeeNumber] = useState("");
  const [driverNumber, setDriverNumber] = useState(suggestedDriverNumber);
  const [category, setCategory] = useState<string>(DEFAULT_DRIVER_CATEGORY);
  const [bloodGroup, setBloodGroup] = useState<string>("O+");
  const [mobileNumber, setMobileNumber] = useState("");
  const [validUntil, setValidUntil] = useState(oneYearLater);
  const [emergencyContactName, setEmergencyContactName] = useState("");
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
  const [workLocation, setWorkLocation] = useState(defaultWorkLocation);
  const [notes, setNotes] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleFileChange(file: File | null) {
    setPhotoFile(file);
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    if (file) {
      setPhotoPreviewUrl(URL.createObjectURL(file));
    } else {
      setPhotoPreviewUrl(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/drivers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          employeeNumber,
          driverNumber,
          category: category.trim() || DEFAULT_DRIVER_CATEGORY,
          workLocation,
          bloodGroup,
          mobileNumber,
          validUntil: new Date(`${validUntil}T23:59:59.000Z`).toISOString(),
          emergencyContactName,
          emergencyContactPhone,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data?.error?.message || "Failed to create driver record.");
        setIsSubmitting(false);
        return;
      }

      const driverId = data.driver.id as string;

      if (photoFile) {
        const fd = new FormData();
        fd.append("file", photoFile);
        const photoRes = await fetch(`/api/drivers/${driverId}/photo`, {
          method: "POST",
          body: fd,
        });
        if (!photoRes.ok) {
          const pData = await photoRes.json().catch(() => ({}));
          setErrorMessage(
            `Driver created, but photo upload failed: ${pData?.error?.message || "Invalid photo."}`
          );
          router.push(`/drivers/${driverId}`);
          return;
        }
      }

      router.push(`/drivers/${driverId}`);
      router.refresh();
    } catch {
      setErrorMessage("Network error while creating driver.");
      setIsSubmitting(false);
    }
  }

  return (
    <form className="card" onSubmit={handleSubmit} noValidate>
      {errorMessage && (
        <div
          role="alert"
          style={{
            background: "#FEF2F2",
            color: "#991B1B",
            border: "1px solid #EF4444",
            borderRadius: "0.5rem",
            padding: "0.75rem 1rem",
            marginBottom: "1rem",
            fontWeight: 600,
          }}
        >
          {errorMessage}
        </div>
      )}

      <div className="form-grid-2">
        <div className="field">
          <label htmlFor="fullName">
            Full Name <span aria-hidden="true">*</span>
          </label>
          <span id="fullName-hint" className="field-hint">
            Use full legal name printed on the ID card (label demo entries clearly).
          </span>
          <input
            id="fullName"
            name="fullName"
            type="text"
            className="input"
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
            aria-describedby="fullName-hint"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="employeeNumber">
            Employee / ID Number <span aria-hidden="true">*</span>
          </label>
          <span id="emp-hint" className="field-hint">
            Unique internal ID (letters, numbers, -, _, /). Card-only; never shown publicly.
          </span>
          <input
            id="employeeNumber"
            name="employeeNumber"
            type="text"
            className="input"
            required
            pattern="[A-Za-z0-9\-_/]{2,50}"
            spellCheck={false}
            aria-describedby="emp-hint"
            value={employeeNumber}
            onChange={(e) => setEmployeeNumber(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="driverNumber">
            Driver Number <span aria-hidden="true">*</span>
          </label>
          <span id="drvNo-hint" className="field-hint">
            Auto-suggested sequence ({suggestedDriverNumber}); editable if required.
          </span>
          <input
            id="driverNumber"
            name="driverNumber"
            type="text"
            className="input"
            required
            pattern="[A-Za-z0-9\-_/]{1,30}"
            spellCheck={false}
            aria-describedby="drvNo-hint"
            value={driverNumber}
            onChange={(e) => setDriverNumber(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="category">
            Category <span aria-hidden="true">*</span>
          </label>
          <input
            id="category"
            name="category"
            type="text"
            className="input"
            required
            minLength={2}
            maxLength={60}
            placeholder="e.g. CAR DRIVER"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="bloodGroup">
            Blood Group <span aria-hidden="true">*</span>
          </label>
          <select
            id="bloodGroup"
            name="bloodGroup"
            className="select"
            required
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
          <label htmlFor="mobileNumber">
            Mobile Number <span aria-hidden="true">*</span>
          </label>
          <span id="mobile-hint" className="field-hint">
            Stored encrypted at rest; never displayed on public verification page.
          </span>
          <input
            id="mobileNumber"
            name="mobileNumber"
            type="tel"
            className="input"
            required
            pattern="\+?[0-9\s\-()]{7,20}"
            autoComplete="tel"
            aria-describedby="mobile-hint"
            value={mobileNumber}
            onChange={(e) => setMobileNumber(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="validUntil">
            Validity Date <span aria-hidden="true">*</span>
          </label>
          <input
            id="validUntil"
            name="validUntil"
            type="date"
            className="input"
            required
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="emergencyContactName">
            Emergency Contact Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="emergencyContactName"
            name="emergencyContactName"
            type="text"
            className="input"
            required
            minLength={2}
            value={emergencyContactName}
            onChange={(e) => setEmergencyContactName(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="emergencyContactPhone">
            Emergency Contact Number <span aria-hidden="true">*</span>
          </label>
          <input
            id="emergencyContactPhone"
            name="emergencyContactPhone"
            type="tel"
            className="input"
            required
            pattern="\+?[0-9\s\-()]{7,20}"
            value={emergencyContactPhone}
            onChange={(e) => setEmergencyContactPhone(e.target.value)}
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor="workLocation">Work Location</label>
        <input
          id="workLocation"
          name="workLocation"
          type="text"
          className="input"
          required
          value={workLocation}
          onChange={(e) => setWorkLocation(e.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="photo">Driver Photograph (JPEG, PNG, or WebP, max 5 MB)</label>
        <span id="photo-hint" className="field-hint">
          EXIF metadata is automatically stripped and stored privately outside web root.
        </span>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "1rem",
            alignItems: "center",
            padding: "0.85rem",
            border: "1px dashed #CBD5E1",
            borderRadius: "0.5rem",
            background: "#F9FAFB",
          }}
        >
          <label
            htmlFor="photo"
            className="btn btn-secondary btn-sm"
            style={{ cursor: "pointer", margin: 0 }}
          >
            <UploadCloud size={16} aria-hidden="true" />
            <span>{photoFile ? "Change Photograph" : "Select Photograph"}</span>
          </label>
          <input
            id="photo"
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-describedby="photo-hint"
            className="visually-hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
          />
          {photoPreviewUrl && (
            <img
              src={photoPreviewUrl}
              alt="Selected driver preview"
              style={{
                width: "64px",
                height: "80px",
                objectFit: "cover",
                borderRadius: "0.4rem",
                border: "1px solid #0B4A6F",
              }}
            />
          )}
          <span style={{ fontSize: "0.84rem", color: "#4B5563" }}>
            {photoFile ? photoFile.name : "No photograph selected yet (can also upload after creating)."}
          </span>
        </div>
      </div>

      <div className="field">
        <label htmlFor="notes">Internal Notes (Optional, encrypted)</label>
        <textarea
          id="notes"
          name="notes"
          className="textarea"
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
        <button type="button" className="btn btn-secondary" onClick={() => router.push("/drivers")}>
          Cancel
        </button>
        <button type="submit" disabled={isSubmitting} className="btn btn-primary">
          <UserPlus size={17} aria-hidden="true" />
          <span>{isSubmitting ? "Creating Driver..." : "Create Driver & Issue QR"}</span>
        </button>
      </div>
    </form>
  );
}
