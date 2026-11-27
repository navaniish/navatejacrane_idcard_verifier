"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  CARD_TERMS_AND_CONDITIONS,
  DEFAULT_COMPANY_NAME,
  DEFAULT_WORK_LOCATION,
} from "@navateja/validation";
import type { DriverDetail, SystemSettingsDto } from "@navateja/api-contract";

interface Cr80CardPreviewProps {
  driver: DriverDetail;
  settings: SystemSettingsDto;
}

export function Cr80CardPreview({ driver, settings }: Cr80CardPreviewProps) {
  const [qrSrc, setQrSrc] = useState<string>("");

  useEffect(() => {
    let active = true;
    if (driver.verificationUrl) {
      QRCode.toDataURL(driver.verificationUrl, {
        width: 320,
        margin: 1,
        color: { dark: "#0B1E36", light: "#FFFFFF" },
      })
        .then((url) => {
          if (active) setQrSrc(url);
        })
        .catch(() => {});
    } else {
      setQrSrc("");
    }
    return () => {
      active = false;
    };
  }, [driver.verificationUrl]);

  const initials = driver.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || "")
    .join("")
    .toUpperCase();

  const logoSrc = "/brand/navateja-header-logo.png";
  const employeeNo = driver.employeeNumber || driver.driverNumber;
  const vendorName = settings.companyName || DEFAULT_COMPANY_NAME;
  const siteName = "RAYALSEEMA JSW STEEL";
  const workLoc = driver.workLocation || settings.workLocation || DEFAULT_WORK_LOCATION;
  const vendorContactName = driver.emergencyContactName || "SURESH BABU";
  const vendorContactPhone = driver.emergencyContactPhone || "+91 9492410821";
  const driverPhone = driver.mobileNumber || "+91 8331888730";
  const dobText = "01/05/1993";

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "2rem", justifyContent: "center", alignItems: "flex-start" }}>
      {/* 1. FRONT CARD PREVIEW (CR80 Portrait: 53.98mm x 85.60mm -> 270px x 428px) */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem", maxWidth: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 800, color: "#0B4A6F", letterSpacing: "0.04em" }}>
            CR80 FRONT (53.98 × 85.60 mm)
          </span>
          <span style={{ fontSize: "0.68rem", fontWeight: 700, background: "#EFF6FF", color: "#0B4A6F", padding: "0.1rem 0.45rem", borderRadius: "9999px", border: "1px solid #BFDBFE" }}>
            EXACT PHYSICAL PRINT DESIGN
          </span>
        </div>

        <div
          style={{
            width: "270px",
            height: "428px",
            background: "#FFFFFF",
            border: "1px solid #CBD5E1",
            borderRadius: "14px",
            overflow: "hidden",
            position: "relative",
            boxShadow: "0 10px 25px rgba(11, 30, 54, 0.12)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          {/* Curved Header Wave SVG matching exact Front Header */}
          <svg viewBox="0 0 540 190" preserveAspectRatio="none" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "95px", zIndex: 1, pointerEvents: "none" }}>
            <path d="M 0,104 Q 90,138 184,148 Q 78,144 0,184 Z" fill="#FFD200" />
            <path d="M 0,80 Q 82,118 164,144 Q 80,124 0,96 Z" fill="#FFD200" />
            <path d="M 0,96 Q 80,124 164,144 Q 88,136 0,104 Z" fill="#022044" />
            <path d="M 540,80 Q 435,124 328,150 Q 440,132 540,106 Z" fill="#FFD200" />
            <path d="M 0,0 L 540,0 L 540,80 C 430,126 340,154 260,154 C 175,154 90,124 0,80 Z" fill="#022044" />
          </svg>

          {/* Logo centered inside Navy Header */}
          <div style={{ position: "relative", zIndex: 2, display: "flex", justifyContent: "center", paddingTop: "10px" }}>
            <img
              src={logoSrc}
              alt={vendorName}
              style={{ maxHeight: "54px", maxWidth: "160px", objectFit: "contain", display: "block" }}
            />
          </div>

          {/* Circular Portrait Photo with Double Yellow + Navy Ring Border */}
          <div
            style={{
              position: "absolute",
              top: "62px",
              left: "50%",
              transform: "translateX(-50%)",
              width: "130px",
              height: "130px",
              borderRadius: "50%",
              border: "4.5px solid #FFC107",
              background: "#FFFFFF",
              padding: "3px",
              boxShadow: "0 4px 12px rgba(2, 32, 68, 0.2)",
              zIndex: 3,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: "100%",
                height: "100%",
                borderRadius: "50%",
                border: "2.5px solid #022044",
                background: "#E0F2FE",
                overflow: "hidden",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {driver.photoUrl ? (
                <img
                  src={driver.photoUrl}
                  alt={driver.fullName}
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              ) : (
                <span style={{ fontSize: "28px", fontWeight: 800, color: "#0B4A6F" }}>{initials}</span>
              )}
            </div>
          </div>

          {/* 7-Row Data Table Card */}
          <div
            style={{
              position: "absolute",
              top: "194px",
              left: "16px",
              right: "16px",
              background: "#FFFFFF",
              border: "1.2px solid #D1D5DB",
              borderRadius: "10px",
              boxShadow: "0 3px 10px rgba(11, 30, 54, 0.06)",
              padding: "4px 8px",
              zIndex: 2,
            }}
          >
            {/* Row 1: ID No */}
            <div style={{ display: "flex", alignItems: "center", padding: "2.8px 0", borderBottom: "1px solid #F1F5F9", fontSize: "10.5px" }}>
              <div style={{ width: "18px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#0B4A6F" strokeWidth="2.2"><rect width="18" height="14" x="3" y="5" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M15 9h2"/><path d="M15 13h2"/><path d="M6 17a3 3 0 0 1 6 0"/></svg>
              </div>
              <span style={{ width: "56px", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>ID No</span>
              <span style={{ width: "10px", textAlign: "center", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>:</span>
              <span style={{ flex: 1, fontWeight: 800, color: "#0F172A", textTransform: "uppercase", paddingLeft: "4px" }}>{employeeNo}</span>
            </div>

            {/* Row 2: Name */}
            <div style={{ display: "flex", alignItems: "center", padding: "2.8px 0", borderBottom: "1px solid #F1F5F9", fontSize: "10.5px" }}>
              <div style={{ width: "18px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="#334155"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2"/></svg>
              </div>
              <span style={{ width: "56px", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>Name</span>
              <span style={{ width: "10px", textAlign: "center", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>:</span>
              <span style={{ flex: 1, fontWeight: 800, color: "#0F172A", textTransform: "uppercase", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingLeft: "4px" }}>{driver.fullName}</span>
            </div>

            {/* Row 3: Blood Group */}
            <div style={{ display: "flex", alignItems: "center", padding: "2.8px 0", borderBottom: "1px solid #F1F5F9", fontSize: "10.5px" }}>
              <div style={{ width: "18px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="#DC2626"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>
              </div>
              <span style={{ width: "56px", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>Blood</span>
              <span style={{ width: "10px", textAlign: "center", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>:</span>
              <span style={{ flex: 1, fontWeight: 900, color: "#DC2626", textTransform: "uppercase", paddingLeft: "4px" }}>{driver.bloodGroup}</span>
            </div>

            {/* Row 4: DOB */}
            <div style={{ display: "flex", alignItems: "center", padding: "2.8px 0", borderBottom: "1px solid #F1F5F9", fontSize: "10.5px" }}>
              <div style={{ width: "18px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#334155" strokeWidth="2"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><circle cx="8" cy="14" r="1" fill="#334155"/><circle cx="12" cy="14" r="1" fill="#334155"/><circle cx="16" cy="14" r="1" fill="#334155"/><circle cx="8" cy="18" r="1" fill="#334155"/><circle cx="12" cy="18" r="1" fill="#334155"/></svg>
              </div>
              <span style={{ width: "56px", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>DOB</span>
              <span style={{ width: "10px", textAlign: "center", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>:</span>
              <span style={{ flex: 1, fontWeight: 800, color: "#0F172A", paddingLeft: "4px" }}>{dobText}</span>
            </div>

            {/* Row 5: Phone */}
            <div style={{ display: "flex", alignItems: "center", padding: "2.8px 0", borderBottom: "1px solid #F1F5F9", fontSize: "10.5px" }}>
              <div style={{ width: "18px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="#334155"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
              </div>
              <span style={{ width: "56px", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>Phone</span>
              <span style={{ width: "10px", textAlign: "center", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>:</span>
              <span style={{ flex: 1, fontWeight: 800, color: "#0F172A", paddingLeft: "4px" }}>{driverPhone}</span>
            </div>

            {/* Row 6: Vendor */}
            <div style={{ display: "flex", alignItems: "center", padding: "2.8px 0", borderBottom: "1px solid #F1F5F9", fontSize: "10.5px" }}>
              <div style={{ width: "18px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#334155" strokeWidth="2"><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M8 10h.01M16 10h.01M8 14h.01M16 14h.01"/></svg>
              </div>
              <span style={{ width: "56px", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>Vendor</span>
              <span style={{ width: "10px", textAlign: "center", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>:</span>
              <span style={{ flex: 1, fontWeight: 800, color: "#0F172A", textTransform: "uppercase", paddingLeft: "4px" }}>{vendorName}</span>
            </div>

            {/* Row 7: Category */}
            <div style={{ display: "flex", alignItems: "center", padding: "2.8px 0", fontSize: "10.5px" }}>
              <div style={{ width: "18px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="#334155"><rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
              </div>
              <span style={{ width: "56px", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>Category</span>
              <span style={{ width: "10px", textAlign: "center", fontWeight: 700, color: "#0F172A", flexShrink: 0 }}>:</span>
              <span style={{ flex: 1, fontWeight: 800, color: "#0F172A", textTransform: "uppercase", paddingLeft: "4px" }}>{driver.category || "CAR DRIVER"}</span>
            </div>
          </div>

          {/* Footer Wave & Crane/Car Silhouette Graphic */}
          <div style={{ position: "absolute", bottom: 0, left: 0, width: "100%", height: "90px", zIndex: 1, overflow: "hidden" }}>
            <svg viewBox="0 676 540 180" preserveAspectRatio="none" style={{ position: "absolute", bottom: 0, left: 0, width: "100%", height: "100%" }}>
              <path d="M 0,742 C 125,686 245,692 348,708 C 430,720 490,710 540,680 L 540,856 L 0,856 Z" fill="#022044" />
              <path d="M 0,770 C 120,694 235,694 345,708 C 435,720 495,706 540,676 L 540,706 C 495,730 430,740 345,724 C 235,704 125,708 0,806 Z" fill="#FFD200" />
            </svg>

            {/* Exact Crane & Car Artwork */}
            <div style={{ position: "absolute", bottom: "8px", left: "26px", right: "26px", height: "52px", zIndex: 2, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
              <img
                src="/brand/navateja-crane-car.png"
                alt="NavaTeja Cranes and Car"
                style={{ width: "100%", maxHeight: "52px", objectFit: "contain", display: "block" }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. BACK CARD PREVIEW */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem", maxWidth: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 800, color: "#0B4A6F", letterSpacing: "0.04em" }}>
            CR80 BACK (53.98 × 85.60 mm)
          </span>
          <span style={{ fontSize: "0.68rem", fontWeight: 700, background: "#EFF6FF", color: "#0B4A6F", padding: "0.1rem 0.45rem", borderRadius: "9999px", border: "1px solid #BFDBFE" }}>
            LIVE SCAN QR &amp; SEAL
          </span>
        </div>

        <div
          style={{
            width: "270px",
            height: "428px",
            background: "#FFFFFF",
            border: "1px solid #CBD5E1",
            borderRadius: "14px",
            overflow: "hidden",
            position: "relative",
            boxShadow: "0 10px 25px rgba(11, 30, 54, 0.12)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          {/* Header Wave SVG matching exact Back Header */}
          <svg viewBox="0 0 540 175" preserveAspectRatio="none" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "86px", zIndex: 1, pointerEvents: "none" }}>
            <path d="M 0,84 C 160,152 380,148 540,76 L 540,104 C 380,162 160,168 0,116 Z" fill="#FFD200" />
            <path d="M 0,0 L 540,0 L 540,76 C 380,148 160,152 0,84 Z" fill="#022044" />
          </svg>

          {/* Logo centered inside Navy Header */}
          <div style={{ position: "relative", zIndex: 2, display: "flex", justifyContent: "center", paddingTop: "7px" }}>
            <img
              src={logoSrc}
              alt={vendorName}
              style={{ maxHeight: "40px", maxWidth: "140px", objectFit: "contain", display: "block" }}
            />
          </div>

          {/* Main Content Area */}
          <div style={{ position: "relative", zIndex: 2, padding: "8px 14px 0", display: "flex", flexDirection: "column", gap: "6px" }}>
            {/* Work Location */}
            <div>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "3px", background: "#FFC107", color: "#0F172A", fontSize: "10px", fontWeight: 800, padding: "2px 8px", borderRadius: "9999px", marginBottom: "2px" }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="#0F172A"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>
                <span>Work Location</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "10.5px", fontWeight: 800, color: "#0F172A", lineHeight: 1.15, whiteSpace: "nowrap" }}>{siteName}</div>
                  <div style={{ fontSize: "9px", fontWeight: 700, color: "#334155", lineHeight: 1.25 }}>
                    SUNAPARALLA PALLE (V),<br />
                    JAMMALAMADUGU (M)
                  </div>
                </div>
                {/* Factory Watermark */}
                <div style={{ width: "110px", height: "54px", flexShrink: 0, display: "flex", alignItems: "flex-end", justifyContent: "flex-end" }}>
                  <img
                    src="/brand/navateja-factory-watermark.png"
                    alt="Factory Watermark"
                    style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
                  />
                </div>
              </div>
            </div>

            {/* Terms & Conditions */}
            <div>
              <div style={{ background: "#FFC107", borderRadius: "4px 4px 0 0", padding: "2.5px 7px", display: "flex", alignItems: "center", justifyContent: "space-between", color: "#0F172A", fontSize: "10px", fontWeight: 900 }}>
                <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#0F172A" strokeWidth="2.4"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect width="8" height="4" x="8" y="2" rx="1"/></svg>
                  <span>TERMS &amp; CONDITIONS</span>
                </div>
                <div style={{ width: "42px", height: "12px", background: "repeating-linear-gradient(-45deg, #0F172A, #0F172A 3.5px, #FFC107 3.5px, #FFC107 7px)", borderRadius: "2px", opacity: 0.85 }} />
              </div>
              <div style={{ background: "#F0F4F8", border: "1px solid #CBD5E1", borderTop: "none", borderRadius: "0 0 5px 5px", padding: "4px 7px" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "3.5px" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "4px", fontSize: "8.5px", fontWeight: 600, color: "#1E293B", lineHeight: 1.2 }}>
                    <span style={{ width: "13px", height: "13px", background: "#0B1E36", color: "#FFFFFF", borderRadius: "50%", fontSize: "7.5px", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: "1px" }}>1</span>
                    <span>This ID card is the property of the issuing vendor/company.</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "4px", fontSize: "8.5px", fontWeight: 600, color: "#1E293B", lineHeight: 1.2 }}>
                    <span style={{ width: "13px", height: "13px", background: "#0B1E36", color: "#FFFFFF", borderRadius: "50%", fontSize: "7.5px", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: "1px" }}>2</span>
                    <span>The card must be displayed at all times while on duty.</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "4px", fontSize: "8.5px", fontWeight: 600, color: "#1E293B", lineHeight: 1.2 }}>
                    <span style={{ width: "13px", height: "13px", background: "#0B1E36", color: "#FFFFFF", borderRadius: "50%", fontSize: "7.5px", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: "1px" }}>3</span>
                    <span>This ID card is valid only for authorized work at the site.</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Vendor Details */}
            <div>
              <div style={{ background: "#FFC107", borderRadius: "4px 4px 0 0", padding: "2.5px 7px", display: "flex", alignItems: "center", justifyContent: "space-between", color: "#0F172A", fontSize: "10px", fontWeight: 900 }}>
                <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="#0F172A"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                  <span>VENDOR DETAILS</span>
                </div>
                <div style={{ width: "42px", height: "12px", background: "repeating-linear-gradient(-45deg, #0F172A, #0F172A 3.5px, #FFC107 3.5px, #FFC107 7px)", borderRadius: "2px", opacity: 0.85 }} />
              </div>
              <div style={{ background: "#F0F4F8", border: "1px solid #CBD5E1", borderTop: "none", borderRadius: "0 0 5px 5px", padding: "4px 7px" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "2px", fontSize: "9.5px" }}>
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <div style={{ width: "16px", display: "flex", alignItems: "center" }}>
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="#334155"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2"/></svg>
                    </div>
                    <span style={{ width: "42px", fontWeight: 700, color: "#0F172A" }}>Name</span>
                    <span style={{ width: "10px", fontWeight: 700, color: "#0F172A" }}>:</span>
                    <span style={{ fontWeight: 800, color: "#0F172A", textTransform: "uppercase" }}>{vendorContactName}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <div style={{ width: "16px", display: "flex", alignItems: "center" }}>
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="#334155"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                    </div>
                    <span style={{ width: "42px", fontWeight: 700, color: "#0F172A" }}>Cell</span>
                    <span style={{ width: "10px", fontWeight: 700, color: "#0F172A" }}>:</span>
                    <span style={{ fontWeight: 800, color: "#0F172A" }}>{vendorContactPhone}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Grid: Framed QR Code (Left) & Official Stamp (Right) */}
          <div style={{ position: "relative", zIndex: 2, padding: "0 10px 4px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px" }}>
            {/* Left: QR Code with 4 yellow corner brackets */}
            <div style={{ display: "flex", alignItems: "center", gap: "5px", flex: "1 1 auto", minWidth: 0 }}>
              <div
                style={{
                  position: "relative",
                  width: "62px",
                  height: "62px",
                  padding: "4px",
                  background: "#FFFFFF",
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {/* 4 Yellow Corners */}
                <span style={{ position: "absolute", top: 0, left: 0, width: "11px", height: "11px", borderTop: "2.5px solid #FFC107", borderLeft: "2.5px solid #FFC107" }} />
                <span style={{ position: "absolute", top: 0, right: 0, width: "11px", height: "11px", borderTop: "2.5px solid #FFC107", borderRight: "2.5px solid #FFC107" }} />
                <span style={{ position: "absolute", bottom: 0, left: 0, width: "11px", height: "11px", borderBottom: "2.5px solid #FFC107", borderLeft: "2.5px solid #FFC107" }} />
                <span style={{ position: "absolute", bottom: 0, right: 0, width: "11px", height: "11px", borderBottom: "2.5px solid #FFC107", borderRight: "2.5px solid #FFC107" }} />
                {qrSrc ? (
                  <img src={qrSrc} alt="Verification QR Code" style={{ width: "100%", height: "100%", display: "block" }} />
                ) : (
                  <span style={{ fontSize: "10px", color: "#64748B" }}>No QR</span>
                )}
              </div>
              <div style={{ fontSize: "9px", fontWeight: 800, color: "#0B1E36", lineHeight: 1.25, whiteSpace: "nowrap" }}>
                Scan QR for<br />
                ID<br />
                Verification
              </div>
            </div>

            {/* Vertical Divider */}
            <div style={{ width: "1.2px", height: "68px", background: "#CBD5E1", flexShrink: 0 }} />

            {/* Right: Official Blue Circular Rubber Stamp */}
            <div style={{ flex: "0 0 auto", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <img
                src="/brand/navateja-company-seal.png"
                alt="NAVATEJA CRANES Company Seal"
                style={{ width: "80px", height: "80px", objectFit: "contain", display: "block" }}
              />
            </div>
          </div>

          {/* Bottom Footer Navy Wave SVG matching exact backfooter */}
          <svg viewBox="0 740 540 116" preserveAspectRatio="none" style={{ position: "absolute", bottom: 0, left: 0, width: "100%", height: "58px", zIndex: 1, pointerEvents: "none" }}>
            <path d="M 0,814 C 110,782 210,806 275,814 C 365,824 460,796 540,750 L 540,766 C 460,812 365,834 275,820 C 210,808 110,796 0,836 Z" fill="#FFD200" />
            <path d="M 0,836 C 115,798 215,812 280,822 C 370,836 465,814 540,770 L 540,856 L 0,856 Z" fill="#022044" />
          </svg>
        </div>
      </div>
    </div>
  );
}
