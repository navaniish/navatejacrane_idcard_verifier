import { jsPDF } from "jspdf";
import type { CardProject } from "./types";

async function urlToDataUrl(url: string): Promise<string> {
  if (!url || url.startsWith("data:")) return url;
  const res = await fetch(url);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function serializeCleanSvg(svgElement: SVGSVGElement): Promise<string> {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('[data-editor-overlay="true"]').forEach((node) => node.remove());
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
  clone.setAttribute("viewBox", "0 0 540 856");
  clone.setAttribute("width", "54mm");
  clone.setAttribute("height", "85.6mm");
  clone.removeAttribute("class");

  const images = Array.from(clone.querySelectorAll("image"));
  await Promise.all(
    images.map(async (img) => {
      const href = img.getAttribute("href") || img.getAttribute("xlink:href");
      if (href && !href.startsWith("data:")) {
        try {
          const dataUrl = await urlToDataUrl(href);
          img.setAttribute("href", dataUrl);
        } catch {
          // keep original href if fetch fails
        }
      }
    })
  );

  const serializer = new XMLSerializer();
  return `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadCardSvg(svgElement: SVGSVGElement, filename: string): Promise<void> {
  const svgString = await serializeCleanSvg(svgElement);
  triggerDownload(new Blob([svgString], { type: "image/svg+xml;charset=utf-8" }), filename);
}

export async function svgToHighResPngDataUrl(
  svgElement: SVGSVGElement,
  scale: number = 3
): Promise<string> {
  const svgString = await serializeCleanSvg(svgElement);
  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = blobUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = 540 * scale;
    canvas.height = 856 * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png", 1.0);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header = "data:image/png;base64", base64 = ""] = dataUrl.split(",");
  const mimeMatch = header.match(/data:([^;]+)/);
  const mime = mimeMatch?.[1] || "image/png";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function downloadCardPng(
  svgElement: SVGSVGElement,
  filename: string,
  scale: number = 4
): Promise<void> {
  const dataUrl = await svgToHighResPngDataUrl(svgElement, scale);
  triggerDownload(dataUrlToBlob(dataUrl), filename);
}

export async function downloadCombinedCardPng(params: {
  frontSvg: SVGSVGElement;
  backSvg: SVGSVGElement;
  filename: string;
  scale?: number;
}): Promise<void> {
  const scale = params.scale ?? 3;
  const [frontUrl, backUrl] = await Promise.all([
    svgToHighResPngDataUrl(params.frontSvg, scale),
    svgToHighResPngDataUrl(params.backSvg, scale),
  ]);

  const loadImg = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

  const [frontImg, backImg] = await Promise.all([loadImg(frontUrl), loadImg(backUrl)]);
  const pad = 48 * scale;
  const gap = 36 * scale;
  const cardW = 540 * scale;
  const cardH = 856 * scale;

  const canvas = document.createElement("canvas");
  canvas.width = pad * 2 + cardW * 2 + gap;
  canvas.height = pad * 2 + cardH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(frontImg, pad, pad, cardW, cardH);
  ctx.drawImage(backImg, pad + cardW + gap, pad, cardW, cardH);

  const dataUrl = canvas.toDataURL("image/png", 1.0);
  triggerDownload(dataUrlToBlob(dataUrl), params.filename);
}

export async function downloadEditedPhotoPng(params: {
  src: string;
  width: number;
  height: number;
  clipCircle?: boolean;
  borderColor?: string;
  borderWidth?: number;
  imageScale?: number;
  imageOffsetX?: number;
  imageOffsetY?: number;
  filename: string;
}): Promise<void> {
  if (!params.src) throw new Error("No photo uploaded to export.");
  const scale = 3;
  const w = Math.max(100, Math.round(params.width * scale));
  const h = Math.max(100, Math.round(params.height * scale));
  const safeSrc = await urlToDataUrl(params.src);

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = safeSrc;
  });

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) / 2;

  ctx.save();
  if (params.clipCircle) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  }

  // Fill background
  ctx.fillStyle = "#F1F5F9";
  ctx.fillRect(0, 0, w, h);

  // Aspect-cover draw with user's zoom & pan offsets
  const imgZoom = params.imageScale ?? 1;
  const offX = (params.imageOffsetX ?? 0) * scale;
  const offY = (params.imageOffsetY ?? 0) * scale;
  const coverScale = Math.max(w / img.width, h / img.height) * imgZoom;
  const dw = img.width * coverScale;
  const dh = img.height * coverScale;
  const dx = cx - dw / 2 + offX;
  const dy = cy - dh / 2 + offY;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();

  if (params.clipCircle && (params.borderWidth ?? 0) > 0) {
    const bw = (params.borderWidth ?? 5) * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, r - bw / 2, 0, Math.PI * 2);
    ctx.strokeStyle = params.borderColor || "#022044";
    ctx.lineWidth = bw;
    ctx.stroke();
  }

  const dataUrl = canvas.toDataURL("image/png", 1.0);
  triggerDownload(dataUrlToBlob(dataUrl), params.filename);
}

export async function exportCombinedPdfWithJsPdf(params: {
  frontSvg: SVGSVGElement;
  backSvg: SVGSVGElement;
  filename: string;
}): Promise<void> {
  const [frontPng, backPng] = await Promise.all([
    svgToHighResPngDataUrl(params.frontSvg, 4), // 2160 x 3424 (~1016 DPI at 54x85.6mm)
    svgToHighResPngDataUrl(params.backSvg, 4),
  ]);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [54, 85.6],
    compress: true,
  });

  // Page 1: Front Side (exact 54 x 85.6 mm, 0 margins)
  doc.addImage(frontPng, "PNG", 0, 0, 54, 85.6, undefined, "FAST");

  // Page 2: Back Side (exact 54 x 85.6 mm, 0 margins)
  doc.addPage([54, 85.6], "portrait");
  doc.addImage(backPng, "PNG", 0, 0, 54, 85.6, undefined, "FAST");

  doc.save(params.filename);
}

export function downloadProjectJson(project: CardProject, filename: string): void {
  const json = JSON.stringify(project, null, 2);
  triggerDownload(new Blob([json], { type: "application/json;charset=utf-8" }), filename);
}
