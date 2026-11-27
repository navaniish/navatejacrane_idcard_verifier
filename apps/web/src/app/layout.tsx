import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "NAVATEJA CRANES — EV Driver ID Verification",
    template: "%s | NAVATEJA CRANES",
  },
  description:
    "NAVATEJA CRANES EV Car Driver identification, QR verification, and CR80 ID card management portal.",
  icons: {
    icon: "/brand/navateja-mark-cutout.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
