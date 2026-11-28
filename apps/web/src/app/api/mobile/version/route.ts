import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const versionCode = Number(process.env.MOBILE_VERSION_CODE || "2");
  const latestVersion = process.env.MOBILE_LATEST_VERSION || "1.0.1";
  const apkUrl =
    process.env.MOBILE_APK_URL ||
    "https://github.com/navaniish/navatejacrane_idcard_verifier/releases/latest/download/app-release.apk";
  const releaseNotes =
    process.env.MOBILE_RELEASE_NOTES ||
    "Includes skeleton loaders, pull-to-refresh, Android Back/Close handling, and wireless updates.";
  const forceUpdate = process.env.MOBILE_FORCE_UPDATE === "true";

  return NextResponse.json(
    {
      latestVersion,
      versionCode: Number.isFinite(versionCode) ? versionCode : 2,
      apkUrl,
      releaseNotes,
      forceUpdate,
      checkedAt: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
