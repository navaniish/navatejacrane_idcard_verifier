import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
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
  const pngBuffer = await QRCode.toBuffer(verificationUrl, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 1,
    width: 480,
    color: {
      dark: "#1F2937",
      light: "#FFFFFF",
    },
  });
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
    (await renderPdfWithPdfLib({
      input: renderInput,
      masterBuffer: cutouts.masterBuffer,
      horizontalBuffer: cutouts.horizontalBuffer,
      qrBuffer: qr.pngBuffer,
      photoBuffer,
    }));

  const safeSlug = found.detail.driverNumber.replace(/[^A-Za-z0-9_-]/g, "_");
  return {
    pdfBuffer,
    filename: `navateja-driver-${safeSlug}-cr80.pdf`,
    engine: chromePdf ? "playwright-chrome" : "pdf-lib",
    html,
  };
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
  const exe = findChromeExecutable();
  if (!exe) return null;

  let browser;
  try {
    browser = await chromium.launch({
      executablePath: exe,
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({
      viewport: { width: 540, height: 856 },
      deviceScaleFactor: 2,
    });
    await page.setContent(html, { waitUntil: "networkidle" });
    const cards = await page.$$(".cr80-card");
    const target = params.side === "back" ? cards[1] : cards[0];
    if (!target) return null;
    const pngBytes = await target.screenshot({ type: "png" });
    const safeSlug = found.detail.driverNumber.replace(/[^A-Za-z0-9_-]/g, "_");
    return {
      pngBuffer: Buffer.from(pngBytes),
      filename: `navateja-driver-${safeSlug}-cr80-${params.side}.png`,
    };
  } finally {
    await browser?.close().catch(() => {});
  }
}
