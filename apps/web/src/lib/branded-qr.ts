import QRCode from "qrcode";

let cachedLogoImg: Promise<HTMLImageElement | null> | null = null;

function loadBrandMark(): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (cachedLogoImg) return cachedLogoImg;

  cachedLogoImg = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/brand/navateja-mark-cutout@3x.png";
  });
  return cachedLogoImg;
}

export async function generateBrandedQrDataUrl(
  value: string,
  options?: { width?: number; darkColor?: string }
): Promise<string> {
  const size = options?.width ?? 320;
  const darkColor = options?.darkColor ?? "#0B1E36";

  const baseDataUrl = await QRCode.toDataURL(value, {
    width: size,
    margin: 1,
    errorCorrectionLevel: "H",
    color: { dark: darkColor, light: "#FFFFFF" },
  });

  if (typeof document === "undefined") return baseDataUrl;

  const [qrImg, logoImg] = await Promise.all([
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = baseDataUrl;
    }),
    loadBrandMark(),
  ]);

  if (!qrImg || !logoImg) return baseDataUrl;

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return baseDataUrl;

  ctx.drawImage(qrImg, 0, 0, size, size);

  const badgeSize = Math.round(size * 0.24);
  const x = (size - badgeSize) / 2;
  const y = (size - badgeSize) / 2;
  const radius = Math.round(badgeSize * 0.16);

  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#FFD200";
  ctx.lineWidth = Math.max(2, Math.round(size * 0.01));
  ctx.beginPath();
  ctx.roundRect(x, y, badgeSize, badgeSize, radius);
  ctx.fill();
  ctx.stroke();

  const pad = Math.round(badgeSize * 0.13);
  const maxLogo = badgeSize - pad * 2;
  const scale = Math.min(maxLogo / logoImg.width, maxLogo / logoImg.height);
  const drawW = logoImg.width * scale;
  const drawH = logoImg.height * scale;
  ctx.drawImage(logoImg, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);

  return canvas.toDataURL("image/png");
}
