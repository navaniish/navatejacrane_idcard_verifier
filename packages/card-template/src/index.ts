import {
  CARD_TERMS_AND_CONDITIONS,
  CR80_PORTRAIT_MM,
  DEFAULT_COMPANY_NAME,
  DEFAULT_DRIVER_CATEGORY,
  DEFAULT_WORK_LOCATION,
} from "@navateja/validation";

export interface Cr80CardRenderInput {
  companyName?: string;
  companyTagline?: string;
  fullName: string;
  category?: string;
  driverNumber: string;
  employeeNumber: string;
  bloodGroup: string;
  validUntilFormatted: string;
  workLocation?: string;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  showEmergencyOnCard?: boolean;
  showAuthorizedSignatureBox?: boolean;
  photoDataUrl: string | null;
  qrDataUrl: string;
  masterLogoDataUrl: string;
  horizontalLogoDataUrl: string;
  whiteLogoDataUrl?: string;
  craneCarDataUrl?: string;
  factoryWatermarkDataUrl?: string;
  companySealDataUrl?: string;
  includeBleed?: boolean;
  cardTemplateVersion?: string;
  mobileNumber?: string | null;
  dob?: string | null;
  vendorName?: string;
  vendorContactName?: string;
  vendorContactPhone?: string;
  siteName?: string;
  gstin?: string;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NT";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function getCr80CardCss(includeBleed: boolean = false): string {
  const bleed = includeBleed ? CR80_PORTRAIT_MM.bleed : 0;
  const pageW = (CR80_PORTRAIT_MM.width + bleed * 2).toFixed(2);
  const pageH = (CR80_PORTRAIT_MM.height + bleed * 2).toFixed(2);

  return `
    @page {
      size: ${pageW}mm ${pageH}mm;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0F172A;
      -webkit-font-smoothing: antialiased;
    }
    .cr80-sheet {
      width: ${pageW}mm;
      height: ${pageH}mm;
      padding: ${bleed}mm;
      background: #FFFFFF;
      position: relative;
      page-break-after: always;
      break-after: page;
      overflow: hidden;
    }
    .cr80-sheet:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .crop-mark {
      position: absolute;
      background: #94A3B8;
      pointer-events: none;
    }
    .cr80-card {
      width: ${CR80_PORTRAIT_MM.width}mm;
      height: ${CR80_PORTRAIT_MM.height}mm;
      background: #FFFFFF;
      color: #0F172A;
      position: relative;
      overflow: hidden;
      border: 0.25mm solid #CBD5E1;
      border-radius: 3.2mm;
    }

    /* FRONT CARD STYLES */
    .cr80-front-container {
      width: 100%;
      height: 100%;
      position: relative;
      background: #FFFFFF;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .cr80-header-wave-svg {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 19.0mm;
      z-index: 1;
      pointer-events: none;
    }

    .cr80-front-header-content {
      position: relative;
      z-index: 2;
      width: 100%;
      display: flex;
      justify-content: center;
      padding-top: 1.4mm;
    }

    .cr80-front-logo {
      height: 10.6mm;
      max-width: 30mm;
      width: auto;
      object-fit: contain;
      display: block;
    }

    .cr80-photo-wrap {
      position: absolute;
      top: 12.6mm;
      left: 50%;
      transform: translateX(-50%);
      width: 25.8mm;
      height: 25.8mm;
      border-radius: 50%;
      border: 0.9mm solid #FFC107;
      background: #FFFFFF;
      padding: 0.6mm;
      box-shadow: 0 1.2mm 3.2mm rgba(2, 32, 68, 0.18);
      z-index: 3;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .cr80-photo-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      border-radius: 50%;
      border: 0.5mm solid #022044;
    }

    .cr80-photo-fallback {
      font-size: 13pt;
      font-weight: 800;
      color: #0B4A6F;
      letter-spacing: 0.5px;
    }

    .cr80-data-card {
      position: absolute;
      top: 38.8mm;
      left: 3.4mm;
      width: 47.18mm;
      background: #FFFFFF;
      border: 0.28mm solid #CBD5E1;
      border-radius: 2.2mm;
      box-shadow: 0 1.2mm 3.5mm rgba(11, 30, 54, 0.06);
      padding: 0.9mm 1.8mm;
      z-index: 2;
    }

    .cr80-data-row {
      display: flex;
      align-items: center;
      padding: 0.55mm 0;
      border-bottom: 0.2mm solid #F1F5F9;
      font-size: 5.1pt;
      line-height: 1.15;
    }
    .cr80-data-row:last-child {
      border-bottom: none;
    }

    .cr80-row-icon {
      width: 3.8mm;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .cr80-row-icon svg {
      width: 2.7mm;
      height: 2.7mm;
      display: block;
    }

    .cr80-row-label {
      width: 11.8mm;
      font-weight: 700;
      color: #0F172A;
      flex-shrink: 0;
    }

    .cr80-row-colon {
      width: 2.2mm;
      text-align: center;
      font-weight: 700;
      color: #0F172A;
      flex-shrink: 0;
    }

    .cr80-row-val {
      flex: 1;
      font-weight: 800;
      color: #0F172A;
      text-transform: uppercase;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      padding-left: 0.6mm;
    }

    .cr80-val-blood {
      color: #DC2626 !important;
      font-weight: 900 !important;
    }

    .cr80-footer-wrap {
      position: absolute;
      bottom: 0;
      left: 0;
      width: 100%;
      height: 12.8mm;
      z-index: 1;
      overflow: hidden;
    }

    .cr80-footer-wave-svg {
      position: absolute;
      bottom: 0;
      left: 0;
      width: 100%;
      height: 100%;
    }

    .cr80-footer-graphic {
      position: absolute;
      bottom: 0.8mm;
      left: 2mm;
      right: 2mm;
      height: 8.5mm;
      z-index: 2;
      display: flex;
      align-items: flex-end;
      justify-content: center;
    }
    .cr80-footer-graphic svg {
      width: 100%;
      max-height: 8.5mm;
      display: block;
    }

    /* BACK CARD STYLES */
    .cr80-back-container {
      width: 100%;
      height: 100%;
      position: relative;
      background: #FFFFFF;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding-bottom: 2mm;
    }

    .cr80-back-header-wave-svg {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 17.5mm;
      z-index: 1;
      pointer-events: none;
    }

    .cr80-back-header-content {
      position: relative;
      z-index: 2;
      width: 100%;
      display: flex;
      justify-content: center;
      padding-top: 1.4mm;
    }

    .cr80-back-logo {
      height: 10.2mm;
      max-width: 28mm;
      width: auto;
      object-fit: contain;
      display: block;
    }

    .cr80-back-main {
      position: relative;
      z-index: 2;
      padding: 1.2mm 2.8mm 0;
      display: flex;
      flex-direction: column;
      gap: 1.2mm;
    }

    /* Work location section */
    .cr80-location-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.6mm;
      background: #FFC107;
      color: #0F172A;
      font-size: 4.8pt;
      font-weight: 800;
      padding: 0.35mm 1.6mm;
      border-radius: 9999px;
      letter-spacing: 0.2px;
      align-self: flex-start;
      margin-bottom: 0.4mm;
    }
    .cr80-location-pill svg {
      width: 2.2mm;
      height: 2.2mm;
      display: block;
    }

    .cr80-location-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.5mm;
      min-height: 7.2mm;
    }

    .cr80-location-text {
      flex: 1;
      min-width: 0;
    }
    .cr80-location-company {
      font-size: 5.6pt;
      font-weight: 800;
      color: #0F172A;
      line-height: 1.15;
      letter-spacing: 0.2px;
    }
    .cr80-location-sub {
      font-size: 4.6pt;
      font-weight: 700;
      color: #334155;
      line-height: 1.2;
    }

    .cr80-plant-svg-wrap {
      width: 15mm;
      height: 7.2mm;
      flex-shrink: 0;
      display: flex;
      align-items: flex-end;
      justify-content: flex-end;
    }
    .cr80-plant-svg-wrap svg {
      width: 100%;
      height: 100%;
      display: block;
    }

    /* Ribbon Tabs */
    .cr80-ribbon-tab {
      background: #FFC107;
      border-radius: 0.9mm 0.9mm 0 0;
      padding: 0.45mm 1.4mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: #0F172A;
      font-size: 5.0pt;
      font-weight: 900;
      letter-spacing: 0.2px;
    }
    .cr80-ribbon-left {
      display: flex;
      align-items: center;
      gap: 0.8mm;
    }
    .cr80-ribbon-left svg {
      width: 2.4mm;
      height: 2.4mm;
      display: block;
    }
    .cr80-ribbon-stripes {
      width: 9mm;
      height: 2.6mm;
      background: repeating-linear-gradient(
        -45deg,
        #0F172A,
        #0F172A 0.8mm,
        #FFC107 0.8mm,
        #FFC107 1.6mm
      );
      border-radius: 0.4mm;
      opacity: 0.85;
    }

    .cr80-ribbon-box {
      background: #F0F4F8;
      border: 0.25mm solid #CBD5E1;
      border-top: none;
      border-radius: 0 0 1.1mm 1.1mm;
      padding: 0.85mm 1.4mm;
    }

    /* Terms List */
    .cr80-terms-list {
      display: flex;
      flex-direction: column;
      gap: 0.65mm;
    }
    .cr80-terms-item {
      display: flex;
      align-items: flex-start;
      gap: 0.9mm;
      font-size: 4.1pt;
      font-weight: 600;
      color: #1E293B;
      line-height: 1.18;
    }
    .cr80-terms-num {
      width: 2.8mm;
      height: 2.8mm;
      background: #0B1E36;
      color: #FFFFFF;
      border-radius: 50%;
      font-size: 3.3pt;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-top: 0.15mm;
    }

    /* Vendor Table */
    .cr80-vendor-table {
      display: flex;
      flex-direction: column;
      gap: 0.45mm;
    }
    .cr80-vendor-row {
      display: flex;
      align-items: center;
      font-size: 4.5pt;
      line-height: 1.15;
    }
    .cr80-vendor-icon {
      width: 3.2mm;
      display: flex;
      align-items: center;
    }
    .cr80-vendor-icon svg {
      width: 2.3mm;
      height: 2.3mm;
    }
    .cr80-vendor-label {
      width: 8.5mm;
      font-weight: 700;
      color: #0F172A;
    }
    .cr80-vendor-colon {
      width: 2mm;
      font-weight: 700;
      color: #0F172A;
    }
    .cr80-vendor-val {
      font-weight: 800;
      color: #0F172A;
      text-transform: uppercase;
    }

    /* Bottom verification & stamp row */
    .cr80-back-bottom-grid {
      position: relative;
      z-index: 2;
      padding: 0 2.8mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.5mm;
      margin-top: 0.5mm;
    }

    .cr80-qr-col {
      display: flex;
      align-items: center;
      gap: 1.2mm;
      flex: 1;
    }

    .cr80-qr-box {
      position: relative;
      width: 14mm;
      height: 14mm;
      padding: 1.0mm;
      background: #FFFFFF;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .cr80-qr-corner {
      position: absolute;
      width: 2.5mm;
      height: 2.5mm;
      border-color: #FFC107;
      border-style: solid;
    }
    .cr80-qr-corner-tl { top: 0; left: 0; border-width: 0.55mm 0 0 0.55mm; }
    .cr80-qr-corner-tr { top: 0; right: 0; border-width: 0.55mm 0.55mm 0 0; }
    .cr80-qr-corner-bl { bottom: 0; left: 0; border-width: 0 0 0.55mm 0.55mm; }
    .cr80-qr-corner-br { bottom: 0; right: 0; border-width: 0 0.55mm 0.55mm 0; }

    .cr80-qr-img {
      width: 100%;
      height: 100%;
      display: block;
      image-rendering: pixelated;
    }

    .cr80-qr-caption {
      font-size: 4.3pt;
      font-weight: 800;
      color: #0B1E36;
      line-height: 1.2;
      white-space: nowrap;
    }

    .cr80-back-divider-line {
      width: 0.28mm;
      height: 15mm;
      background: #CBD5E1;
      flex-shrink: 0;
    }

    .cr80-stamp-col {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .cr80-stamp-col svg {
      width: 16.5mm;
      height: 16.5mm;
      display: block;
    }

    .cr80-back-footer-wave-svg {
      position: absolute;
      bottom: 0;
      left: 0;
      width: 100%;
      height: 11.6mm;
      z-index: 1;
      pointer-events: none;
    }
  `;
}

function renderBleedMarks(): string {
  const b = CR80_PORTRAIT_MM.bleed;
  const w = CR80_PORTRAIT_MM.width;
  const h = CR80_PORTRAIT_MM.height;
  const len = 1.6;
  return `
    <span class="crop-mark" style="left:${b}mm;top:0;width:0.15mm;height:${len}mm;"></span>
    <span class="crop-mark" style="left:${b + w}mm;top:0;width:0.15mm;height:${len}mm;"></span>
    <span class="crop-mark" style="left:${b}mm;bottom:0;width:0.15mm;height:${len}mm;"></span>
    <span class="crop-mark" style="left:${b + w}mm;bottom:0;width:0.15mm;height:${len}mm;"></span>
    <span class="crop-mark" style="top:${b}mm;left:0;height:0.15mm;width:${len}mm;"></span>
    <span class="crop-mark" style="top:${b + h}mm;left:0;height:0.15mm;width:${len}mm;"></span>
    <span class="crop-mark" style="top:${b}mm;right:0;height:0.15mm;width:${len}mm;"></span>
    <span class="crop-mark" style="top:${b + h}mm;right:0;height:0.15mm;width:${len}mm;"></span>
  `;
}

export function renderCr80CardSides(input: Cr80CardRenderInput): {
  frontHtml: string;
  backHtml: string;
} {
  const companyName = escapeHtml(input.companyName || DEFAULT_COMPANY_NAME);
  const fullName = escapeHtml(input.fullName);
  const category = escapeHtml(input.category || "CAR DRIVER");
  const driverNumber = escapeHtml(input.driverNumber);
  const employeeNumber = escapeHtml(input.employeeNumber || driverNumber);
  const bloodGroup = escapeHtml(input.bloodGroup);
  const mobileNumber = escapeHtml(input.mobileNumber || "+91 8331888730");
  const dob = escapeHtml(input.dob || "01/05/1993");
  const vendorName = escapeHtml(input.vendorName || "NAVATEJA CRANES");
  const siteName = escapeHtml(input.siteName || "RAYALSEEMA JSW STEEL");
  const workLocation = escapeHtml(input.workLocation || DEFAULT_WORK_LOCATION);
  const vendorContactName = escapeHtml(input.vendorContactName || input.emergencyContactName || "SURESH BABU");
  const vendorContactPhone = escapeHtml(input.vendorContactPhone || input.emergencyContactPhone || "+91 9492410821");
  const initials = escapeHtml(getInitials(input.fullName));
  const logoSrc = escapeHtml(input.whiteLogoDataUrl || input.masterLogoDataUrl);

  const photoHtml = input.photoDataUrl
    ? `<img class="cr80-photo-img" src="${escapeHtml(input.photoDataUrl)}" alt="${fullName} photograph" />`
    : `<span class="cr80-photo-fallback">${initials}</span>`;

  // FRONT FACE
  const frontHtml = `
    <article class="cr80-card" aria-label="Driver ID Card Front">
      <div class="cr80-front-container">
        <!-- Curved Header Wave SVG matching exact Front Header -->
        <svg class="cr80-header-wave-svg" viewBox="0 0 540 190" preserveAspectRatio="none">
          <path d="M 0,104 Q 90,138 184,148 Q 78,144 0,184 Z" fill="#FFD200"/>
          <path d="M 0,80 Q 82,118 164,144 Q 80,124 0,96 Z" fill="#FFD200"/>
          <path d="M 0,96 Q 80,124 164,144 Q 88,136 0,104 Z" fill="#022044"/>
          <path d="M 540,80 Q 435,124 328,150 Q 440,132 540,106 Z" fill="#FFD200"/>
          <path d="M 0,0 L 540,0 L 540,80 C 430,126 340,154 260,154 C 175,154 90,124 0,80 Z" fill="#022044"/>
        </svg>

        <!-- Centered Logo inside Navy Header -->
        <div class="cr80-front-header-content">
          <img class="cr80-front-logo" src="${logoSrc}" alt="${companyName} logo" />
        </div>

        <!-- Circular Portrait Photo with Gold Ring -->
        <div class="cr80-photo-wrap">
          ${photoHtml}
        </div>

        <!-- 7-Row Data Table Card -->
        <div class="cr80-data-card">
          <!-- Row 1: ID No -->
          <div class="cr80-data-row">
            <div class="cr80-row-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="#0B4A6F" stroke-width="2.2"><rect width="18" height="14" x="3" y="5" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M15 9h2"/><path d="M15 13h2"/><path d="M6 17a3 3 0 0 1 6 0"/></svg>
            </div>
            <span class="cr80-row-label">ID No</span>
            <span class="cr80-row-colon">:</span>
            <span class="cr80-row-val">${employeeNumber}</span>
          </div>

          <!-- Row 2: Name -->
          <div class="cr80-data-row">
            <div class="cr80-row-icon">
              <svg viewBox="0 0 24 24" fill="#334155"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2"/></svg>
            </div>
            <span class="cr80-row-label">Name</span>
            <span class="cr80-row-colon">:</span>
            <span class="cr80-row-val">${fullName}</span>
          </div>

          <!-- Row 3: Blood Group -->
          <div class="cr80-data-row">
            <div class="cr80-row-icon">
              <svg viewBox="0 0 24 24" fill="#DC2626"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>
            </div>
            <span class="cr80-row-label">Blood</span>
            <span class="cr80-row-colon">:</span>
            <span class="cr80-row-val cr80-val-blood">${bloodGroup}</span>
          </div>

          <!-- Row 4: DOB -->
          <div class="cr80-data-row">
            <div class="cr80-row-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="#334155" stroke-width="2"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><circle cx="8" cy="14" r="1" fill="#334155"/><circle cx="12" cy="14" r="1" fill="#334155"/><circle cx="16" cy="14" r="1" fill="#334155"/><circle cx="8" cy="18" r="1" fill="#334155"/><circle cx="12" cy="18" r="1" fill="#334155"/></svg>
            </div>
            <span class="cr80-row-label">DOB</span>
            <span class="cr80-row-colon">:</span>
            <span class="cr80-row-val">${dob}</span>
          </div>

          <!-- Row 5: Phone -->
          <div class="cr80-data-row">
            <div class="cr80-row-icon">
              <svg viewBox="0 0 24 24" fill="#334155"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            </div>
            <span class="cr80-row-label">Phone</span>
            <span class="cr80-row-colon">:</span>
            <span class="cr80-row-val">${mobileNumber}</span>
          </div>

          <!-- Row 6: Vendor -->
          <div class="cr80-data-row">
            <div class="cr80-row-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="#334155" stroke-width="2"><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M8 10h.01M16 10h.01M8 14h.01M16 14h.01"/></svg>
            </div>
            <span class="cr80-row-label">Vendor</span>
            <span class="cr80-row-colon">:</span>
            <span class="cr80-row-val">${vendorName}</span>
          </div>

          <!-- Row 7: Category -->
          <div class="cr80-data-row">
            <div class="cr80-row-icon">
              <svg viewBox="0 0 24 24" fill="#334155"><rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
            </div>
            <span class="cr80-row-label">Category</span>
            <span class="cr80-row-colon">:</span>
            <span class="cr80-row-val">${category}</span>
          </div>
        </div>

        <!-- Footer Navy Wave with Yellow Accent & Exact Crane/Car Artwork -->
        <div class="cr80-footer-wrap" style="height: 17mm;">
          <svg class="cr80-footer-wave-svg" viewBox="0 676 540 180" preserveAspectRatio="none">
            <path d="M 0,742 C 125,686 245,692 348,708 C 430,720 490,710 540,680 L 540,856 L 0,856 Z" fill="#022044"/>
            <path d="M 0,770 C 120,694 235,694 345,708 C 435,720 495,706 540,676 L 540,706 C 495,730 430,740 345,724 C 235,704 125,708 0,806 Z" fill="#FFD200"/>
          </svg>

          <div class="cr80-footer-graphic" style="height: 10.5mm; bottom: 1.4mm; left: 4mm; right: 4mm;">
            ${
              input.craneCarDataUrl
                ? `<img src="${escapeHtml(input.craneCarDataUrl)}" alt="NavaTeja Cranes and Car" style="width:100%;max-height:10.5mm;object-fit:contain;display:block;" />`
                : `<svg viewBox="0 0 280 76" preserveAspectRatio="xMidYMid meet">
              <g fill="#FFFFFF">
                <rect x="15" y="48" width="112" height="12" rx="2"/>
                <path d="M96,39 L115,39 L125,48 L96,48 Z"/>
                <rect x="99" y="41" width="12" height="6" fill="#0B1E36" rx="1"/>
                <rect x="25" y="42" width="38" height="8" rx="1"/>
                <polygon points="28,44 165,12 168,17 31,48"/>
                <line x1="48" y1="41" x2="152" y2="15" stroke="#0B1E36" stroke-width="1.4"/>
                <line x1="166" y1="15" x2="166" y2="42" stroke="#FFFFFF" stroke-width="1.6"/>
                <path d="M166,42 C166,47 162,50 158,48 C155,46 157,43 160,44" fill="none" stroke="#FFFFFF" stroke-width="1.8"/>
                <circle cx="28" cy="62" r="5.5" fill="#FFFFFF" stroke="#0B1E36" stroke-width="2.2"/>
                <circle cx="45" cy="62" r="5.5" fill="#FFFFFF" stroke="#0B1E36" stroke-width="2.2"/>
                <circle cx="62" cy="62" r="5.5" fill="#FFFFFF" stroke="#0B1E36" stroke-width="2.2"/>
                <circle cx="112" cy="62" r="5.5" fill="#FFFFFF" stroke="#0B1E36" stroke-width="2.2"/>
                <path d="M165,52 C172,45 182,42 198,42 C212,42 222,46 230,52 L245,52 C249,52 252,56 250,60 L158,60 C156,56 160,52 165,52 Z"/>
                <path d="M174,50 L191,50 L191,44 C182,44 177,46 174,50 Z" fill="#0B1E36"/>
                <path d="M194,50 L215,50 L209,44 L194,44 Z" fill="#0B1E36"/>
                <circle cx="178" cy="61" r="5" fill="#FFFFFF" stroke="#0B1E36" stroke-width="1.8"/>
                <circle cx="232" cy="61" r="5" fill="#FFFFFF" stroke="#0B1E36" stroke-width="1.8"/>
              </g>
            </svg>`
            }
          </div>
        </div>
      </div>
    </article>
  `;

  // BACK FACE
  const backHtml = `
    <article class="cr80-card" aria-label="Driver ID Card Back">
      <div class="cr80-back-container">
        <!-- Curved Header Wave SVG matching exact Back Header -->
        <svg class="cr80-back-header-wave-svg" viewBox="0 0 540 175" preserveAspectRatio="none">
          <path d="M 0,84 C 160,152 380,148 540,76 L 540,104 C 380,162 160,168 0,116 Z" fill="#FFD200"/>
          <path d="M 0,0 L 540,0 L 540,76 C 380,148 160,152 0,84 Z" fill="#022044"/>
        </svg>

        <!-- Centered Logo inside Navy Header -->
        <div class="cr80-back-header-content">
          <img class="cr80-back-logo" src="${logoSrc}" alt="${companyName} logo" />
        </div>

        <!-- Main Body Content -->
        <div class="cr80-back-main">
          <!-- 1. Work Location -->
          <div>
            <div class="cr80-location-pill">
              <svg viewBox="0 0 24 24" fill="#0F172A"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>
              <span>Work Location</span>
            </div>
            <div class="cr80-location-row">
              <div class="cr80-location-text">
                <div class="cr80-location-company">${siteName}</div>
                <div class="cr80-location-sub">
                  SUNAPARALLA PALLE (V),<br/>
                  JAMMALAMADUGU (M)
                </div>
              </div>
              <div class="cr80-plant-svg-wrap" style="width: 21mm; height: 10.5mm;">
                ${
                  input.factoryWatermarkDataUrl
                    ? `<img src="${escapeHtml(input.factoryWatermarkDataUrl)}" alt="Factory Watermark" style="width:100%;height:100%;object-fit:contain;display:block;" />`
                    : `<svg viewBox="0 0 120 65" preserveAspectRatio="xMidYMid meet">
                  <path d="M8,65 L8,45 L22,45 L22,65 L32,65 L32,36 L42,36 L42,65 L50,65 L50,22 L54,22 L54,16 L58,16 L58,22 L62,22 L62,65 L68,65 L68,26 L72,26 L72,10 L76,10 L76,26 L80,26 L80,65 L86,65 L86,32 L92,32 L92,14 L96,14 L96,32 L102,32 L102,65 L112,65 L112,65 Z" fill="#94A3B8" opacity="0.55"/>
                  <polygon points="4,65 14,50 28,50 33,65" fill="#94A3B8" opacity="0.4"/>
                  <polygon points="36,65 46,44 64,44 70,65" fill="#94A3B8" opacity="0.4"/>
                  <polygon points="76,65 86,40 104,40 114,65" fill="#94A3B8" opacity="0.4"/>
                </svg>`
                }
              </div>
            </div>
          </div>

          <!-- 2. Terms & Conditions -->
          <div>
            <div class="cr80-ribbon-tab">
              <div class="cr80-ribbon-left">
                <svg viewBox="0 0 24 24" fill="none" stroke="#0F172A" stroke-width="2.4"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect width="8" height="4" x="8" y="2" rx="1"/></svg>
                <span>TERMS &amp; CONDITIONS</span>
              </div>
              <div class="cr80-ribbon-stripes"></div>
            </div>
            <div class="cr80-ribbon-box">
              <div class="cr80-terms-list">
                <div class="cr80-terms-item">
                  <span class="cr80-terms-num">1</span>
                  <span>This ID card is the property of the issuing vendor/company.</span>
                </div>
                <div class="cr80-terms-item">
                  <span class="cr80-terms-num">2</span>
                  <span>The card must be displayed at all times while on duty.</span>
                </div>
                <div class="cr80-terms-item">
                  <span class="cr80-terms-num">3</span>
                  <span>This ID card is valid only for authorized work at the site.</span>
                </div>
              </div>
            </div>
          </div>

          <!-- 3. Vendor Details -->
          <div>
            <div class="cr80-ribbon-tab">
              <div class="cr80-ribbon-left">
                <svg viewBox="0 0 24 24" fill="#0F172A"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                <span>VENDOR DETAILS</span>
              </div>
              <div class="cr80-ribbon-stripes"></div>
            </div>
            <div class="cr80-ribbon-box">
              <div class="cr80-vendor-table">
                <div class="cr80-vendor-row">
                  <div class="cr80-vendor-icon">
                    <svg viewBox="0 0 24 24" fill="#334155"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2"/></svg>
                  </div>
                  <span class="cr80-vendor-label">Name</span>
                  <span class="cr80-vendor-colon">:</span>
                  <span class="cr80-vendor-val">${vendorContactName}</span>
                </div>
                <div class="cr80-vendor-row">
                  <div class="cr80-vendor-icon">
                    <svg viewBox="0 0 24 24" fill="#334155"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                  </div>
                  <span class="cr80-vendor-label">Cell</span>
                  <span class="cr80-vendor-colon">:</span>
                  <span class="cr80-vendor-val">${vendorContactPhone}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 4. Bottom Grid: QR Code (Left) & Official Stamp (Right) -->
        <div class="cr80-back-bottom-grid">
          <!-- Left: Framed QR Code -->
          <div class="cr80-qr-col">
            <div class="cr80-qr-box">
              <div class="cr80-qr-corner cr80-qr-corner-tl"></div>
              <div class="cr80-qr-corner cr80-qr-corner-tr"></div>
              <div class="cr80-qr-corner cr80-qr-corner-bl"></div>
              <div class="cr80-qr-corner cr80-qr-corner-br"></div>
              <img class="cr80-qr-img" src="${escapeHtml(input.qrDataUrl)}" alt="Verification QR Code" />
            </div>
            <div class="cr80-qr-caption">
              Scan QR for<br/>
              ID<br/>
              Verification
            </div>
          </div>

          <!-- Vertical Divider Line -->
          <div class="cr80-back-divider-line"></div>

          <!-- Right: Official Circular Blue Rubber Stamp -->
          <div class="cr80-stamp-col">
            ${
              input.companySealDataUrl
                ? `<img src="${escapeHtml(input.companySealDataUrl)}" alt="NAVATEJA CRANES Company Seal" style="width:17mm;height:17mm;object-fit:contain;display:block;" />`
                : `<svg viewBox="0 0 160 160">
              <circle cx="80" cy="80" r="76" fill="none" stroke="#1E40AF" stroke-width="2.4"/>
              <circle cx="80" cy="80" r="70" fill="none" stroke="#1E40AF" stroke-width="1.1"/>
              <path id="gstinArc" d="M 22,80 A 58,58 0 1,1 138,80" fill="none"/>
              <text font-family="-apple-system, BlinkMacSystemFont, Arial, sans-serif" font-size="10.8" font-weight="900" fill="#1E40AF" letter-spacing="1.1">
                <textPath href="#gstinArc" startOffset="50%" text-anchor="middle">
                  GSTIN: 37BMUPB4555Q1Z6
                </textPath>
              </text>
              <text x="80" y="64" font-family="-apple-system, BlinkMacSystemFont, Arial, sans-serif" font-size="13.5" font-weight="900" fill="#1E40AF" text-anchor="middle" letter-spacing="0.4">NAVATEJA</text>
              <text x="80" y="79" font-family="-apple-system, BlinkMacSystemFont, Arial, sans-serif" font-size="13.5" font-weight="900" fill="#1E40AF" text-anchor="middle" letter-spacing="0.4">CRANES</text>
              <line x1="28" y1="84" x2="132" y2="84" stroke="#1E40AF" stroke-width="0.8"/>
              <text x="80" y="95" font-family="-apple-system, BlinkMacSystemFont, Arial, sans-serif" font-size="7.2" font-weight="800" fill="#1E40AF" text-anchor="middle">★ # 5/65, MORAGUDI (VIL), ★</text>
              <text x="80" y="106" font-family="-apple-system, BlinkMacSystemFont, Arial, sans-serif" font-size="7.2" font-weight="800" fill="#1E40AF" text-anchor="middle">JAMMALAMADUGU - 516 434</text>
              <text x="80" y="117" font-family="-apple-system, BlinkMacSystemFont, Arial, sans-serif" font-size="7.6" font-weight="800" fill="#1E40AF" text-anchor="middle">YSR (Dist.) A.P.</text>
            </svg>`
            }
          </div>
        </div>

        <!-- Footer Navy Wave with Yellow Accent matching exact backfooter -->
        <svg class="cr80-back-footer-wave-svg" viewBox="0 740 540 116" preserveAspectRatio="none">
          <path d="M 0,814 C 110,782 210,806 275,814 C 365,824 460,796 540,750 L 540,766 C 460,812 365,834 275,820 C 210,808 110,796 0,836 Z" fill="#FFD200"/>
          <path d="M 0,836 C 115,798 215,812 280,822 C 370,836 465,814 540,770 L 540,856 L 0,856 Z" fill="#022044"/>
        </svg>
      </div>
    </article>
  `;

  return { frontHtml, backHtml };
}

export function renderCr80CardDocumentHtml(input: Cr80CardRenderInput): string {
  const includeBleed = Boolean(input.includeBleed);
  const css = getCr80CardCss(includeBleed);
  const { frontHtml, backHtml } = renderCr80CardSides(input);
  const marks = includeBleed ? renderBleedMarks() : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(input.fullName)} — NAVATEJA CRANES ID Card</title>
  <style>${css}</style>
</head>
<body>
  <section class="cr80-sheet">${marks}${frontHtml}</section>
  <section class="cr80-sheet">${marks}${backHtml}</section>
</body>
</html>`;
}
