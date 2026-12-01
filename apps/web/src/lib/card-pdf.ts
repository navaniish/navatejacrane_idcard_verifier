import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import sharp from "sharp";
import { Resvg } from "@resvg/resvg-js";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { chromium } from "playwright-core";
import {
  CARD_TERMS_AND_CONDITIONS,
  CR80_PORTRAIT_MM,
  DEFAULT_COMPANY_NAME,
  DEFAULT_DRIVER_CATEGORY,
  DEFAULT_WORK_LOCATION,
} from "@navateja/validation";
import { renderCr80CardDocumentHtml, type Cr80CardRenderInput } from "@navateja/card-template";
import { buildVerificationUrl, getDriverById } from "./drivers";
import { getSystemSettings } from "./settings";
import { readDriverPhotoBuffer, readDriverPhotoDataUrl } from "./storage";

function resolveBrandAssetPath(filename: string): string {
  const candidates = [
    path.resolve(process.cwd(), "public/brand", filename),
    path.resolve(process.cwd(), "apps/web/public/brand", filename),
    path.resolve(process.cwd(), "../../assets/brand", filename),
    path.resolve(process.cwd(), "assets/brand", filename),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`Brand asset not found: ${filename}`);
}

export function loadBrandCutoutDataUrls(): {
  masterLogoDataUrl: string;
  horizontalLogoDataUrl: string;
  whiteLogoDataUrl: string;
  craneCarDataUrl: string;
  factoryWatermarkDataUrl: string;
  companySealDataUrl: string;
  masterBuffer: Buffer;
  horizontalBuffer: Buffer;
  whiteBuffer: Buffer;
} {
  const masterBuffer = fs.readFileSync(resolveBrandAssetPath("navateja-master-cutout@3x.png"));
  const horizontalBuffer = fs.readFileSync(
    resolveBrandAssetPath("navateja-horizontal-cutout@3x.png")
  );
  const whiteBuffer = fs.readFileSync(
    resolveBrandAssetPath("navateja-header-logo.png")
  );
  const craneCarBuffer = fs.readFileSync(resolveBrandAssetPath("navateja-crane-car.png"));
  const factoryBuffer = fs.readFileSync(resolveBrandAssetPath("navateja-factory-watermark.png"));
  const sealBuffer = fs.readFileSync(resolveBrandAssetPath("navateja-company-seal.png"));
  return {
    masterLogoDataUrl: `data:image/png;base64,${masterBuffer.toString("base64")}`,
    horizontalLogoDataUrl: `data:image/png;base64,${horizontalBuffer.toString("base64")}`,
    whiteLogoDataUrl: `data:image/png;base64,${whiteBuffer.toString("base64")}`,
    craneCarDataUrl: `data:image/png;base64,${craneCarBuffer.toString("base64")}`,
    factoryWatermarkDataUrl: `data:image/png;base64,${factoryBuffer.toString("base64")}`,
    companySealDataUrl: `data:image/png;base64,${sealBuffer.toString("base64")}`,
    masterBuffer,
    horizontalBuffer,
    whiteBuffer,
  };
}

export function formatCardDate(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function findChromeExecutable(): string | null {
  const envPath = process.env.CHROME_EXECUTABLE_PATH;
  if (envPath && fs.existsSync(envPath)) return envPath;

  const candidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

export async function generateQrDataUrlAndBuffer(verificationUrl: string): Promise<{
  dataUrl: string;
  pngBuffer: Buffer;
}> {
  const qrSize = 480;
  const baseQrBuffer = await QRCode.toBuffer(verificationUrl, {
    type: "png",
    errorCorrectionLevel: "H",
    margin: 1,
    width: qrSize,
    color: {
      dark: "#0B1E36",
      light: "#FFFFFF",
    },
  });

  let pngBuffer = baseQrBuffer;
  try {
    const logoPath = resolveBrandAssetPath("navateja-mark-cutout@3x.png");
    const badgeSize = 112;
    const logoMaxSize = 86;
    const resizedLogo = await sharp(logoPath)
      .resize(logoMaxSize, logoMaxSize, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .png()
      .toBuffer();

    const badgeSvg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${badgeSize}" height="${badgeSize}">
        <rect x="2" y="2" width="${badgeSize - 4}" height="${badgeSize - 4}" rx="18" fill="#FFFFFF" stroke="#FFD200" stroke-width="4"/>
      </svg>`
    );

    const badgeWithLogo = await sharp(badgeSvg)
      .composite([
        {
          input: resizedLogo,
          gravity: "center",
        },
      ])
      .png()
      .toBuffer();

    pngBuffer = await sharp(baseQrBuffer)
      .composite([
        {
          input: badgeWithLogo,
          gravity: "center",
        },
      ])
      .png()
      .toBuffer();
  } catch {
    // Fallback to plain high-ECC QR if brand asset is unavailable
  }

  return {
    pngBuffer,
    dataUrl: `data:image/png;base64,${pngBuffer.toString("base64")}`,
  };
}

async function renderPdfWithPlaywright(html: string): Promise<Buffer | null> {
  const exe = findChromeExecutable();
  if (!exe) return null;

  let browser;
  try {
    browser = await chromium.launch({
      executablePath: exe,
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle" });
    const pdfBytes = await page.pdf({
      preferCSSPageSize: true,
      printBackground: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });
    return Buffer.from(pdfBytes);
  } catch {
    return null;
  } finally {
    await browser?.close().catch(() => {});
  }
}

const MM_TO_PT = 72 / 25.4;

async function renderPdfWithPdfLib(params: {
  input: Cr80CardRenderInput;
  masterBuffer: Buffer;
  horizontalBuffer: Buffer;
  qrBuffer: Buffer;
  photoBuffer: Buffer | null;
}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  const pageW = CR80_PORTRAIT_MM.width * MM_TO_PT;
  const pageH = CR80_PORTRAIT_MM.height * MM_TO_PT;

  const white = rgb(1, 1, 1);
  const charcoal = rgb(31 / 255, 41 / 255, 55 / 255);
  const yellow = rgb(1, 193 / 255, 7 / 255);
  const steelBlue = rgb(11 / 255, 74 / 255, 111 / 255);
  const lightGray = rgb(229 / 255, 231 / 255, 235 / 255);
  const subtleBg = rgb(249 / 255, 250 / 255, 251 / 255);
  const mutedText = rgb(75 / 255, 85 / 255, 99 / 255);

  const masterImg = await doc.embedPng(params.masterBuffer);
  const horizImg = await doc.embedPng(params.horizontalBuffer);
  const qrImg = await doc.embedPng(params.qrBuffer);
  const photoImg = params.photoBuffer ? await doc.embedJpg(params.photoBuffer).catch(() => null) : null;

  // FRONT PAGE
  const front = doc.addPage([pageW, pageH]);
  front.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: white });
  front.drawRectangle({ x: 0, y: pageH - 2.2 * MM_TO_PT, width: pageW, height: 2.2 * MM_TO_PT, color: yellow });
  front.drawRectangle({ x: 0, y: pageH - 2.7 * MM_TO_PT, width: pageW, height: 0.5 * MM_TO_PT, color: steelBlue });

  const mScale = Math.min((28 * MM_TO_PT) / masterImg.width, (13 * MM_TO_PT) / masterImg.height);
  const mW = masterImg.width * mScale;
  const mH = masterImg.height * mScale;
  front.drawImage(masterImg, {
    x: (pageW - mW) / 2,
    y: pageH - 4.2 * MM_TO_PT - mH,
    width: mW,
    height: mH,
  });

  // Designation pill
  const pillW = 30 * MM_TO_PT;
  const pillH = 4.6 * MM_TO_PT;
  const pillX = (pageW - pillW) / 2;
  const pillY = pageH - 23.5 * MM_TO_PT;
  front.drawRectangle({
    x: pillX,
    y: pillY,
    width: pillW,
    height: pillH,
    color: yellow,
    borderColor: charcoal,
    borderWidth: 0.7,
  });
  const catText = params.input.category || DEFAULT_DRIVER_CATEGORY;
  const catW = fontBold.widthOfTextAtSize(catText, 7.2);
  front.drawText(catText, {
    x: (pageW - catW) / 2,
    y: pillY + 3.8,
    size: 7.2,
    font: fontBold,
    color: charcoal,
  });

  // Photo box
  const photoW = 21.5 * MM_TO_PT;
  const photoH = 25.5 * MM_TO_PT;
  const photoX = (pageW - photoW) / 2;
  const photoY = pageH - 51.5 * MM_TO_PT;
  front.drawRectangle({
    x: photoX,
    y: photoY,
    width: photoW,
    height: photoH,
    color: subtleBg,
    borderColor: steelBlue,
    borderWidth: 1.2,
  });
  if (photoImg) {
    front.drawImage(photoImg, { x: photoX + 1, y: photoY + 1, width: photoW - 2, height: photoH - 2 });
  }

  // Driver Name
  const nameText = params.input.fullName.slice(0, 28);
  const nameW = fontBold.widthOfTextAtSize(nameText, 9.2);
  front.drawText(nameText, {
    x: Math.max(8, (pageW - nameW) / 2),
    y: photoY - 13,
    size: 9.2,
    font: fontBold,
    color: charcoal,
  });

  // Metadata Box
  const boxX = 3 * MM_TO_PT;
  const boxW = pageW - 6 * MM_TO_PT;
  const boxY = 7.2 * MM_TO_PT;
  const boxH = 22.5 * MM_TO_PT;
  front.drawRectangle({
    x: boxX,
    y: boxY,
    width: boxW,
    height: boxH,
    color: subtleBg,
    borderColor: lightGray,
    borderWidth: 0.7,
  });

  const cells: [string, string, number, number][] = [
    ["DRIVER NO.", params.input.driverNumber, boxX + 5, boxY + boxH - 12],
    ["EMPLOYEE / ID NO.", params.input.employeeNumber, boxX + boxW / 2 + 2, boxY + boxH - 12],
    ["BLOOD GROUP", params.input.bloodGroup, boxX + 5, boxY + 11],
    ["VALID UNTIL", params.input.validUntilFormatted, boxX + boxW / 2 + 2, boxY + 11],
  ];
  for (const [label, val, cx, cy] of cells) {
    front.drawText(label, { x: cx, y: cy + 7, size: 5, font: fontBold, color: mutedText });
    front.drawText(val.slice(0, 18), {
      x: cx,
      y: cy - 2,
      size: 7,
      font: fontBold,
      color: label === "BLOOD GROUP" ? steelBlue : charcoal,
    });
  }

  // Bottom band
  front.drawRectangle({ x: 0, y: 0, width: pageW, height: 5 * MM_TO_PT, color: charcoal });
  front.drawRectangle({ x: 0, y: 5 * MM_TO_PT, width: pageW, height: 0.6 * MM_TO_PT, color: yellow });
  front.drawText(params.input.companyName || DEFAULT_COMPANY_NAME, {
    x: 7,
    y: 4.5,
    size: 5,
    font: fontBold,
    color: white,
  });
  front.drawText("ID CARD • FRONT", {
    x: pageW - 52,
    y: 4.5,
    size: 5,
    font: fontBold,
    color: yellow,
  });

  // BACK PAGE
  const back = doc.addPage([pageW, pageH]);
  back.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: white });
  back.drawRectangle({ x: 0, y: pageH - 2.2 * MM_TO_PT, width: pageW, height: 2.2 * MM_TO_PT, color: yellow });
  back.drawRectangle({ x: 0, y: pageH - 2.7 * MM_TO_PT, width: pageW, height: 0.5 * MM_TO_PT, color: steelBlue });

  const hScale = Math.min((34 * MM_TO_PT) / horizImg.width, (8 * MM_TO_PT) / horizImg.height);
  const hW = horizImg.width * hScale;
  const hH = horizImg.height * hScale;
  back.drawImage(horizImg, {
    x: (pageW - hW) / 2,
    y: pageH - 4.2 * MM_TO_PT - hH,
    width: hW,
    height: hH,
  });

  const qrSize = 23 * MM_TO_PT;
  const qrX = (pageW - qrSize) / 2;
  const qrY = pageH - 38 * MM_TO_PT;
  back.drawRectangle({
    x: qrX - 2,
    y: qrY - 2,
    width: qrSize + 4,
    height: qrSize + 4,
    color: white,
    borderColor: charcoal,
    borderWidth: 1,
  });
  back.drawImage(qrImg, { x: qrX, y: qrY, width: qrSize, height: qrSize });

  const cap = "Scan QR code to verify live driver card status";
  const capW = fontBold.widthOfTextAtSize(cap, 5.4);
  back.drawText(cap, {
    x: (pageW - capW) / 2,
    y: qrY - 10,
    size: 5.4,
    font: fontBold,
    color: steelBlue,
  });

  const loc = params.input.workLocation || DEFAULT_WORK_LOCATION;
  back.drawText("WORK LOCATION", { x: 8, y: qrY - 23, size: 4.8, font: fontBold, color: mutedText });
  back.drawText(loc.slice(0, 44), { x: 8, y: qrY - 31, size: 5.5, font: fontBold, color: charcoal });

  let cursorY = qrY - 43;
  if (
    params.input.showEmergencyOnCard &&
    params.input.emergencyContactName &&
    params.input.emergencyContactPhone
  ) {
    back.drawText("EMERGENCY CONTACT", { x: 8, y: cursorY, size: 4.8, font: fontBold, color: mutedText });
    back.drawText(
      `${params.input.emergencyContactName} • ${params.input.emergencyContactPhone}`.slice(0, 44),
      { x: 8, y: cursorY - 8, size: 5.5, font: fontBold, color: charcoal }
    );
    cursorY -= 19;
  }

  back.drawText("TERMS & CONDITIONS", { x: 8, y: cursorY, size: 5.2, font: fontBold, color: charcoal });
  cursorY -= 8;
  CARD_TERMS_AND_CONDITIONS.forEach((term, idx) => {
    const line = `${idx + 1}. ${term}`;
    const chunks = line.match(/.{1,45}(\s|$)/g) || [line];
    for (const chunk of chunks) {
      back.drawText(chunk.trim(), { x: 8, y: cursorY, size: 4.7, font: fontRegular, color: charcoal });
      cursorY -= 6.5;
    }
  });

  back.drawRectangle({ x: 0, y: 0, width: pageW, height: 5 * MM_TO_PT, color: charcoal });
  back.drawRectangle({ x: 0, y: 5 * MM_TO_PT, width: pageW, height: 0.6 * MM_TO_PT, color: yellow });
  back.drawText(params.input.cardTemplateVersion || "CR80-WHITE-V1", {
    x: 7,
    y: 4.5,
    size: 5,
    font: fontBold,
    color: white,
  });
  back.drawText(`DRIVER NO. ${params.input.driverNumber}`, {
    x: pageW - 48,
    y: 4.5,
    size: 5,
    font: fontBold,
    color: yellow,
  });

  const saved = await doc.save();
  return Buffer.from(saved);
}

async function renderPdfFromCardPngs(params: {
  input: Cr80CardRenderInput;
}): Promise<Buffer> {
  const bleedMm = params.input.includeBleed ? 3 : 0;
  const pageW = (CR80_PORTRAIT_MM.width + bleedMm * 2) * MM_TO_PT;
  const pageH = (CR80_PORTRAIT_MM.height + bleedMm * 2) * MM_TO_PT;
  const cardW = CR80_PORTRAIT_MM.width * MM_TO_PT;
  const cardH = CR80_PORTRAIT_MM.height * MM_TO_PT;
  const offset = bleedMm * MM_TO_PT;

  const [frontPngBytes, backPngBytes] = await Promise.all([
    renderCr80FallbackPng(params.input, "front"),
    renderCr80FallbackPng(params.input, "back"),
  ]);

  const doc = await PDFDocument.create();
  const frontImg = await doc.embedPng(frontPngBytes);
  const backImg = await doc.embedPng(backPngBytes);

  const frontPage = doc.addPage([pageW, pageH]);
  frontPage.drawImage(frontImg, { x: offset, y: offset, width: cardW, height: cardH });

  const backPage = doc.addPage([pageW, pageH]);
  backPage.drawImage(backImg, { x: offset, y: offset, width: cardW, height: cardH });

  return Buffer.from(await doc.save());
}

export async function generateDriverCr80Pdf(params: {
  driverId: string;
  includeBleed?: boolean;
}): Promise<{
  pdfBuffer: Buffer;
  filename: string;
  engine: "playwright-chrome" | "pdf-lib";
  html: string;
} | null> {
  const found = await getDriverById(params.driverId);
  if (!found) return null;

  const settings = await getSystemSettings();
  const rawToken = found.rawToken;
  if (!rawToken) {
    throw new Error("Driver does not have an active verification token. Rotate QR before printing.");
  }

  const verificationUrl = buildVerificationUrl(rawToken);
  const qr = await generateQrDataUrlAndBuffer(verificationUrl);
  const cutouts = loadBrandCutoutDataUrls();
  const photoDataUrl = await readDriverPhotoDataUrl(found.photoObjectKey);
  const photoBuffer = await readDriverPhotoBuffer(found.photoObjectKey);

  const renderInput: Cr80CardRenderInput = {
    companyName: settings.companyName,
    companyTagline: settings.companyTagline,
    fullName: found.detail.fullName,
    category: found.detail.category || "CAR DRIVER",
    driverNumber: found.detail.driverNumber,
    employeeNumber: found.detail.employeeNumber || found.detail.driverNumber,
    bloodGroup: found.detail.bloodGroup,
    validUntilFormatted: formatCardDate(found.detail.validUntil),
    workLocation: found.detail.workLocation || settings.workLocation,
    emergencyContactName: found.detail.emergencyContactName,
    emergencyContactPhone: found.detail.emergencyContactPhone,
    showEmergencyOnCard: settings.showEmergencyOnCard,
    showAuthorizedSignatureBox: settings.showAuthorizedSignatureBox,
    photoDataUrl,
    qrDataUrl: qr.dataUrl,
    masterLogoDataUrl: cutouts.masterLogoDataUrl,
    horizontalLogoDataUrl: cutouts.horizontalLogoDataUrl,
    whiteLogoDataUrl: cutouts.whiteLogoDataUrl,
    craneCarDataUrl: cutouts.craneCarDataUrl,
    factoryWatermarkDataUrl: cutouts.factoryWatermarkDataUrl,
    companySealDataUrl: cutouts.companySealDataUrl,
    includeBleed: Boolean(params.includeBleed),
    cardTemplateVersion: settings.cardTemplateVersion,
    mobileNumber: found.detail.mobileNumber,
    siteName: "RAYALSEEMA JSW STEEL",
    vendorName: "NAVATEJA CRANES",
    vendorContactName: found.detail.emergencyContactName || "SURESH BABU",
    vendorContactPhone: found.detail.emergencyContactPhone || "+91 9492410821",
  };

  const html = renderCr80CardDocumentHtml(renderInput);
  const chromePdf = await renderPdfWithPlaywright(html);
  const pdfBuffer =
    chromePdf ||
    (await renderPdfFromCardPngs({ input: renderInput }).catch(() =>
      renderPdfWithPdfLib({
        input: renderInput,
        masterBuffer: cutouts.masterBuffer,
        horizontalBuffer: cutouts.horizontalBuffer,
        qrBuffer: qr.pngBuffer,
        photoBuffer,
      })
    ));

  const safeSlug = found.detail.driverNumber.replace(/[^A-Za-z0-9_-]/g, "_");
  return {
    pdfBuffer,
    filename: `navateja-driver-${safeSlug}-cr80.pdf`,
    engine: chromePdf ? "playwright-chrome" : "pdf-lib",
    html,
  };
}

function resolveFontPath(filename: string): string | null {
  const candidates = [
    path.resolve(process.cwd(), "public/fonts", filename),
    path.resolve(process.cwd(), "apps/web/public/fonts", filename),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function renderCr80FallbackPng(
  input: Cr80CardRenderInput,
  side: "front" | "back"
): Promise<Buffer> {
  const company = escapeXml(input.companyName || DEFAULT_COMPANY_NAME);
  const fullName = escapeXml(input.fullName);
  const category = escapeXml(input.category || DEFAULT_DRIVER_CATEGORY);
  const empNo = escapeXml(input.employeeNumber || input.driverNumber);
  const blood = escapeXml(input.bloodGroup);
  const dob = escapeXml(input.dob || "01/05/1993");
  const mobile = escapeXml(input.mobileNumber || "-");
  const vendor = escapeXml(input.vendorName || "NAVATEJA CRANES");
  const siteName = escapeXml(input.siteName || "RAYALSEEMA JSW STEEL");
  const vendorContactName = escapeXml(
    input.vendorContactName || input.emergencyContactName || "DAGGUPATI SURESH BABU"
  );
  const vendorContactPhone = escapeXml(
    input.vendorContactPhone || input.emergencyContactPhone || "+91 9492410821"
  );
  const initials = escapeXml(
    input.fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "NC"
  );

  const logoHref = input.whiteLogoDataUrl || input.masterLogoDataUrl || "";
  const qrHref = input.qrDataUrl || "";
  const photoHref = input.photoDataUrl || "";
  const craneHref = input.craneCarDataUrl || "";
  const factoryHref = input.factoryWatermarkDataUrl || "";
  const sealHref = input.companySealDataUrl || "";

  let svg: string;
  if (side === "front") {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="3424" viewBox="0 0 540 856">
  <defs>
    <clipPath id="cardClip"><rect x="0" y="0" width="540" height="856" rx="22"/></clipPath>
    <clipPath id="photoClip"><circle cx="270" cy="222" r="96"/></clipPath>
  </defs>
  <g clip-path="url(#cardClip)">
    <rect width="540" height="856" fill="#FFFFFF"/>

    <!-- Top Curved Header Waves -->
    <path d="M 0,104 Q 90,138 184,148 Q 78,144 0,184 Z" fill="#FFD200"/>
    <path d="M 0,80 Q 82,118 164,144 Q 80,124 0,96 Z" fill="#FFD200"/>
    <path d="M 0,96 Q 80,124 164,144 Q 88,136 0,104 Z" fill="#022044"/>
    <path d="M 540,80 Q 435,124 328,150 Q 440,132 540,106 Z" fill="#FFD200"/>
    <path d="M 0,0 L 540,0 L 540,80 C 430,126 340,154 260,154 C 175,154 90,124 0,80 Z" fill="#022044"/>

    <!-- Centered White Logo in Navy Header -->
    ${
      logoHref
        ? `<image href="${logoHref}" x="135" y="14" width="270" height="92" preserveAspectRatio="xMidYMid meet"/>`
        : `<text x="270" y="70" text-anchor="middle" font-family="Noto Sans" font-size="30" font-weight="700" fill="#FFFFFF">${company}</text>`
    }

    <!-- Circular Portrait Photo with White + Gold Ring -->
    <circle cx="270" cy="222" r="106" fill="#FFFFFF"/>
    <circle cx="270" cy="222" r="99" fill="#F8FAFC" stroke="#FFD200" stroke-width="8"/>
    ${
      photoHref
        ? `<image href="${photoHref}" x="174" y="126" width="192" height="192" preserveAspectRatio="xMidYMid slice" clip-path="url(#photoClip)"/>`
        : `<text x="270" y="236" text-anchor="middle" font-family="Noto Sans" font-size="44" font-weight="700" fill="#022044">${initials}</text>`
    }

    <!-- 7-Row Data Card -->
    <rect x="34" y="346" width="472" height="354" rx="16" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>

    <!-- Row 1: ID No -->
    <g transform="translate(52, 370)">
      <rect width="18" height="14" x="0" y="2" rx="2" fill="none" stroke="#0B4A6F" stroke-width="2"/>
      <circle cx="6" cy="8" r="2" fill="none" stroke="#0B4A6F" stroke-width="1.8"/>
      <line x1="11" y1="6" x2="15" y2="6" stroke="#0B4A6F" stroke-width="1.8"/>
      <line x1="11" y1="10" x2="15" y2="10" stroke="#0B4A6F" stroke-width="1.8"/>
    </g>
    <text x="80" y="384" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">ID No</text>
    <text x="176" y="384" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">:</text>
    <text x="194" y="384" font-family="Noto Sans" font-size="17" font-weight="700" fill="#0F172A">${empNo}</text>
    <line x1="50" y1="399" x2="490" y2="399" stroke="#F1F5F9" stroke-width="1.2"/>

    <!-- Row 2: Name -->
    <g transform="translate(52, 419)">
      <circle cx="9" cy="5" r="4" fill="#334155"/>
      <path d="M2,17 v-2 a4,4 0 0,1 4,-4 h6 a4,4 0 0,1 4,4 v2 Z" fill="#334155"/>
    </g>
    <text x="80" y="433" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">Name</text>
    <text x="176" y="433" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">:</text>
    <text x="194" y="433" font-family="Noto Sans" font-size="16" font-weight="700" fill="#0F172A">${fullName}</text>
    <line x1="50" y1="448" x2="490" y2="448" stroke="#F1F5F9" stroke-width="1.2"/>

    <!-- Row 3: Blood -->
    <g transform="translate(53, 467)">
      <path d="M8,1 L13.5,7.5 A6.5,6.5 0 1,1 2.5,7.5 Z" fill="#DC2626"/>
    </g>
    <text x="80" y="482" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">Blood</text>
    <text x="176" y="482" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">:</text>
    <text x="194" y="482" font-family="Noto Sans" font-size="17" font-weight="700" fill="#DC2626">${blood}</text>
    <line x1="50" y1="497" x2="490" y2="497" stroke="#F1F5F9" stroke-width="1.2"/>

    <!-- Row 4: DOB -->
    <g transform="translate(52, 517)">
      <rect x="1" y="2" width="16" height="14" rx="2" fill="none" stroke="#334155" stroke-width="1.8"/>
      <line x1="1" y1="7" x2="17" y2="7" stroke="#334155" stroke-width="1.6"/>
      <line x1="5" y1="0" x2="5" y2="4" stroke="#334155" stroke-width="1.8"/>
      <line x1="13" y1="0" x2="13" y2="4" stroke="#334155" stroke-width="1.8"/>
    </g>
    <text x="80" y="531" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">DOB</text>
    <text x="176" y="531" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">:</text>
    <text x="194" y="531" font-family="Noto Sans" font-size="16" font-weight="700" fill="#0F172A">${dob}</text>
    <line x1="50" y1="546" x2="490" y2="546" stroke="#F1F5F9" stroke-width="1.2"/>

    <!-- Row 5: Phone -->
    <g transform="translate(52, 566)">
      <path d="M15,12.5 v2.2 a1.5,1.5 0 0,1 -1.6,1.5 a14,14 0 0,1 -12,-12 a1.5,1.5 0 0,1 1.5,-1.6 h2.2 a1.5,1.5 0 0,1 1.5,1.3 c0.1,0.7 0.3,1.4 0.5,2 a1.5,1.5 0 0,1 -0.3,1.5 l-1,1 a11,11 0 0,0 4.5,4.5 l1,-1 a1.5,1.5 0 0,1 1.5,-0.3 c0.6,0.2 1.3,0.4 2,0.5 a1.5,1.5 0 0,1 1.2,1.4 Z" fill="#334155"/>
    </g>
    <text x="80" y="580" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">Phone</text>
    <text x="176" y="580" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">:</text>
    <text x="194" y="580" font-family="Noto Sans" font-size="16" font-weight="700" fill="#0F172A">${mobile}</text>
    <line x1="50" y1="595" x2="490" y2="595" stroke="#F1F5F9" stroke-width="1.2"/>

    <!-- Row 6: Vendor -->
    <g transform="translate(53, 615)">
      <rect x="2" y="1" width="12" height="16" rx="2" fill="none" stroke="#334155" stroke-width="1.8"/>
      <line x1="6" y1="14" x2="10" y2="14" stroke="#334155" stroke-width="1.8"/>
    </g>
    <text x="80" y="629" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">Vendor</text>
    <text x="176" y="629" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">:</text>
    <text x="194" y="629" font-family="Noto Sans" font-size="16" font-weight="700" fill="#0F172A">${vendor}</text>
    <line x1="50" y1="644" x2="490" y2="644" stroke="#F1F5F9" stroke-width="1.2"/>

    <!-- Row 7: Category -->
    <g transform="translate(52, 664)">
      <rect x="1" y="4" width="16" height="12" rx="2" fill="#334155"/>
      <path d="M6,4 v-2 a1,1 0 0,1 1,-1 h4 a1,1 0 0,1 1,1 v2" fill="none" stroke="#334155" stroke-width="1.8"/>
    </g>
    <text x="80" y="678" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">Category</text>
    <text x="176" y="678" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">:</text>
    <text x="194" y="678" font-family="Noto Sans" font-size="16" font-weight="700" fill="#0F172A">${category}</text>

    <!-- Bottom Curved Footer Wave + Crane & Car -->
    <path d="M 0,726 Q 115,694 235,734 Q 115,716 0,750 Z" fill="#FFD200"/>
    <path d="M 540,686 Q 420,718 295,744 Q 425,730 540,712 Z" fill="#FFD200"/>
    <path d="M 0,746 C 145,712 245,754 370,730 C 445,716 495,700 540,712 L 540,856 L 0,856 Z" fill="#022044"/>
    ${
      craneHref
        ? `<image href="${craneHref}" x="70" y="746" width="400" height="96" preserveAspectRatio="xMidYMid meet"/>`
        : ""
    }
  </g>
</svg>`;
  } else {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="3424" viewBox="0 0 540 856">
  <defs>
    <clipPath id="backClip"><rect x="0" y="0" width="540" height="856" rx="22"/></clipPath>
    <pattern id="hazardStripes" width="14" height="14" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
      <rect width="7" height="14" fill="#022044"/>
      <rect x="7" width="7" height="14" fill="#FFD200"/>
    </pattern>
  </defs>
  <g clip-path="url(#backClip)">
    <rect width="540" height="856" fill="#FFFFFF"/>

    <!-- Top Curved Header Waves -->
    <path d="M 0,84 C 160,152 380,148 540,76 L 540,104 C 380,162 160,168 0,116 Z" fill="#FFD200"/>
    <path d="M 0,0 L 540,0 L 540,76 C 380,148 160,152 0,84 Z" fill="#022044"/>
    ${
      logoHref
        ? `<image href="${logoHref}" x="150" y="14" width="240" height="82" preserveAspectRatio="xMidYMid meet"/>`
        : `<text x="270" y="64" text-anchor="middle" font-family="Noto Sans" font-size="28" font-weight="700" fill="#FFFFFF">${company}</text>`
    }

    <!-- 1. Work Location -->
    <path d="M54,170 c-4.2,0 -7.5,3.3 -7.5,7.5 c0,5.6 7.5,13 7.5,13 s7.5,-7.4 7.5,-13 c0,-4.2 -3.3,-7.5 -7.5,-7.5 Z M54,180.5 a2.7,2.7 0 1,1 0,-5.4 a2.7,2.7 0 0,1 0,5.4 Z" fill="#0F172A"/>
    <rect x="74" y="164" width="174" height="32" rx="16" fill="#FFD200"/>
    <text x="161" y="185" text-anchor="middle" font-family="Noto Sans" font-size="15" font-weight="700" fill="#0F172A">Work Location</text>

    <rect x="34" y="210" width="278" height="78" rx="12" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1.2"/>
    <text x="48" y="233" font-family="Noto Sans" font-size="14" font-weight="700" fill="#0F172A">${siteName}</text>
    <text x="48" y="253" font-family="Noto Sans" font-size="12.5" font-weight="700" fill="#334155">SUNAPARALLA PALLE (V),</text>
    <text x="48" y="271" font-family="Noto Sans" font-size="12.5" font-weight="700" fill="#334155">JAMMALAMADUGU (M)</text>

    ${
      factoryHref
        ? `<image href="${factoryHref}" x="318" y="198" width="192" height="94" preserveAspectRatio="xMidYMid meet"/>`
        : ""
    }

    <!-- 2. Terms & Conditions -->
    <rect x="34" y="308" width="398" height="36" rx="10" fill="#FFD200"/>
    <rect x="50" y="317" width="14" height="17" rx="2" fill="none" stroke="#0F172A" stroke-width="2"/>
    <line x1="53" y1="314" x2="61" y2="314" stroke="#0F172A" stroke-width="2.4"/>
    <text x="74" y="331" font-family="Noto Sans" font-size="15" font-weight="700" fill="#0F172A">TERMS &amp; CONDITIONS</text>
    <polygon points="446,344 456,308 465,308 455,344" fill="#FFD200"/>
    <polygon points="464,344 474,308 483,308 473,344" fill="#FFD200"/>
    <polygon points="482,344 492,308 501,308 491,344" fill="#FFD200"/>

    <rect x="34" y="352" width="472" height="148" rx="12" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1.2"/>
    <circle cx="56" cy="378" r="11" fill="#022044"/>
    <text x="56" y="383" text-anchor="middle" font-family="Noto Sans" font-size="12" font-weight="700" fill="#FFD200">1</text>
    <text x="78" y="376" font-family="Noto Sans" font-size="13.5" font-weight="700" fill="#1E293B">This ID card is the property of the issuing</text>
    <text x="78" y="394" font-family="Noto Sans" font-size="13.5" font-weight="700" fill="#1E293B">vendor/company.</text>
    <line x1="48" y1="406" x2="492" y2="406" stroke="#E2E8F0" stroke-width="1"/>

    <circle cx="56" cy="426" r="11" fill="#022044"/>
    <text x="56" y="431" text-anchor="middle" font-family="Noto Sans" font-size="12" font-weight="700" fill="#FFD200">2</text>
    <text x="78" y="429" font-family="Noto Sans" font-size="13.5" font-weight="700" fill="#1E293B">The card must be displayed at all times while on duty.</text>
    <line x1="48" y1="448" x2="492" y2="448" stroke="#E2E8F0" stroke-width="1"/>

    <circle cx="56" cy="468" r="11" fill="#022044"/>
    <text x="56" y="473" text-anchor="middle" font-family="Noto Sans" font-size="12" font-weight="700" fill="#FFD200">3</text>
    <text x="78" y="467" font-family="Noto Sans" font-size="13.5" font-weight="700" fill="#1E293B">This ID card is valid only for authorized work at the</text>
    <text x="78" y="485" font-family="Noto Sans" font-size="13.5" font-weight="700" fill="#1E293B">site.</text>

    <!-- 3. Vendor Details -->
    <rect x="34" y="518" width="372" height="36" rx="10" fill="#022044"/>
    <rect x="34" y="518" width="44" height="36" rx="10" fill="#FFD200"/>
    <circle cx="56" cy="531" r="3.5" fill="#0F172A"/>
    <path d="M49,543 v-2 a4,4 0 0,1 4,-4 h6 a4,4 0 0,1 4,4 v2 Z" fill="#0F172A"/>
    <text x="90" y="542" font-family="Noto Sans" font-size="15" font-weight="700" fill="#FFFFFF">VENDOR DETAILS</text>
    <polygon points="418,554 428,518 437,518 427,554" fill="#FFD200"/>
    <polygon points="436,554 446,518 455,518 445,554" fill="#FFD200"/>
    <polygon points="454,554 464,518 473,518 463,554" fill="#FFD200"/>

    <circle cx="58" cy="576" r="3.5" fill="#334155"/>
    <path d="M51,588 v-2 a4,4 0 0,1 4,-4 h6 a4,4 0 0,1 4,4 v2 Z" fill="#334155"/>
    <text x="78" y="585" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">Name</text>
    <text x="148" y="585" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">:</text>
    <text x="166" y="585" font-family="Noto Sans" font-size="16" font-weight="700" fill="#0F172A">${vendorContactName}</text>
    <line x1="48" y1="600" x2="492" y2="600" stroke="#CBD5E1" stroke-width="1"/>

    <path d="M64,625 v2 a1.5,1.5 0 0,1 -1.5,1.5 a12,12 0 0,1 -10.5,-10.5 a1.5,1.5 0 0,1 1.5,-1.5 h2 a1.2,1.2 0 0,1 1.2,1 l0.4,1.8 a1.2,1.2 0 0,1 -0.3,1.2 l-0.9,0.9 a9.5,9.5 0 0,0 4,4 l0.9,-0.9 a1.2,1.2 0 0,1 1.2,-0.3 l1.8,0.4 a1.2,1.2 0 0,1 1,1.4 Z" fill="#334155"/>
    <text x="78" y="627" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">Cell</text>
    <text x="148" y="627" font-family="Noto Sans" font-size="16" font-weight="700" fill="#1E293B">:</text>
    <text x="166" y="627" font-family="Noto Sans" font-size="16" font-weight="700" fill="#0F172A">${vendorContactPhone}</text>
    <line x1="48" y1="642" x2="492" y2="642" stroke="#CBD5E1" stroke-width="1"/>

    <!-- 4. Bottom QR + Divider + Company Seal + Footer Wave -->
    <path d="M 34,710 L 34,690 L 54,690" fill="none" stroke="#FFD200" stroke-width="4"/>
    <path d="M 136,690 L 156,690 L 156,710" fill="none" stroke="#FFD200" stroke-width="4"/>
    <path d="M 34,792 L 34,812 L 54,812" fill="none" stroke="#FFD200" stroke-width="4"/>
    <path d="M 136,812 L 156,812 L 156,792" fill="none" stroke="#FFD200" stroke-width="4"/>
    ${qrHref ? `<image href="${qrHref}" x="42" y="698" width="106" height="106"/>` : ""}

    <text x="172" y="732" font-family="Noto Sans" font-size="16" font-weight="700" fill="#0F172A">Scan QR for</text>
    <text x="172" y="754" font-family="Noto Sans" font-size="16" font-weight="700" fill="#0F172A">ID</text>
    <text x="172" y="776" font-family="Noto Sans" font-size="16" font-weight="700" fill="#0F172A">Verification</text>

    <line x1="336" y1="686" x2="336" y2="816" stroke="#CBD5E1" stroke-width="1.5"/>
    ${
      sealHref
        ? `<image href="${sealHref}" x="366" y="688" width="132" height="132" preserveAspectRatio="xMidYMid meet"/>`
        : ""
    }

    <!-- Bottom Curved Footer Wave -->
    <path d="M 0,816 C 170,842 350,828 540,776 L 540,800 C 350,842 170,852 0,832 Z" fill="#FFD200"/>
    <path d="M 0,828 C 170,848 350,838 540,792 L 540,856 L 0,856 Z" fill="#022044"/>
  </g>
</svg>`;
  }

  const fontPath = resolveFontPath("NotoSans-Regular.ttf");
  if (fontPath) {
    const resvg = new Resvg(svg, {
      fitTo: { mode: "width", value: 2160 },
      font: {
        fontFiles: [fontPath],
        loadSystemFonts: false,
        defaultFontFamily: "Noto Sans",
      },
    });
    return Buffer.from(resvg.render().asPng());
  }

  return sharp(Buffer.from(svg)).png().toBuffer();
}

export async function generateDriverCr80Png(params: {
  driverId: string;
  side: "front" | "back";
}): Promise<{
  pngBuffer: Buffer;
  filename: string;
} | null> {
  const found = await getDriverById(params.driverId);
  if (!found) return null;

  const settings = await getSystemSettings();
  const rawToken = found.rawToken;
  if (!rawToken) {
    throw new Error("Driver does not have an active verification token.");
  }

  const verificationUrl = buildVerificationUrl(rawToken);
  const qr = await generateQrDataUrlAndBuffer(verificationUrl);
  const cutouts = loadBrandCutoutDataUrls();
  const photoDataUrl = await readDriverPhotoDataUrl(found.photoObjectKey);

  const renderInput: Cr80CardRenderInput = {
    companyName: settings.companyName,
    companyTagline: settings.companyTagline,
    fullName: found.detail.fullName,
    category: found.detail.category || "CAR DRIVER",
    driverNumber: found.detail.driverNumber,
    employeeNumber: found.detail.employeeNumber || found.detail.driverNumber,
    bloodGroup: found.detail.bloodGroup,
    validUntilFormatted: formatCardDate(found.detail.validUntil),
    workLocation: found.detail.workLocation || settings.workLocation,
    emergencyContactName: found.detail.emergencyContactName,
    emergencyContactPhone: found.detail.emergencyContactPhone,
    showEmergencyOnCard: settings.showEmergencyOnCard,
    showAuthorizedSignatureBox: settings.showAuthorizedSignatureBox,
    photoDataUrl,
    qrDataUrl: qr.dataUrl,
    masterLogoDataUrl: cutouts.masterLogoDataUrl,
    horizontalLogoDataUrl: cutouts.horizontalLogoDataUrl,
    whiteLogoDataUrl: cutouts.whiteLogoDataUrl,
    craneCarDataUrl: cutouts.craneCarDataUrl,
    factoryWatermarkDataUrl: cutouts.factoryWatermarkDataUrl,
    companySealDataUrl: cutouts.companySealDataUrl,
    includeBleed: false,
    cardTemplateVersion: settings.cardTemplateVersion,
    mobileNumber: found.detail.mobileNumber,
    siteName: "RAYALSEEMA JSW STEEL",
    vendorName: "NAVATEJA CRANES",
    vendorContactName: found.detail.emergencyContactName || "SURESH BABU",
    vendorContactPhone: found.detail.emergencyContactPhone || "+91 9492410821",
  };

  const html = renderCr80CardDocumentHtml(renderInput);
  const safeSlug = found.detail.driverNumber.replace(/[^A-Za-z0-9_-]/g, "_");
  const filename = `navateja-driver-${safeSlug}-cr80-${params.side}.png`;

  const exe = findChromeExecutable();
  if (!exe) {
    const pngBuffer = await renderCr80FallbackPng(renderInput, params.side);
    return { pngBuffer, filename };
  }

  let browser;
  try {
    browser = await chromium.launch({
      executablePath: exe,
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({
      viewport: { width: 540, height: 856 },
      deviceScaleFactor: 4,
    });
    await page.setContent(html, { waitUntil: "networkidle" });
    const cards = await page.$$(".cr80-card");
    const target = params.side === "back" ? cards[1] : cards[0];
    if (!target) {
      const pngBuffer = await renderCr80FallbackPng(renderInput, params.side);
      return { pngBuffer, filename };
    }
    const pngBytes = await target.screenshot({ type: "png" });
    return {
      pngBuffer: Buffer.from(pngBytes),
      filename,
    };
  } catch {
    const pngBuffer = await renderCr80FallbackPng(renderInput, params.side);
    return { pngBuffer, filename };
  } finally {
    await browser?.close().catch(() => {});
  }
}
