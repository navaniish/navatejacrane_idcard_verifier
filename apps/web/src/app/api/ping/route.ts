import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    node: process.version,
    vercel: Boolean(process.env.VERCEL),
    hasSessionSecret: Boolean(process.env.SESSION_SECRET),
    hasFirebaseSa: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON),
    dataBackend: process.env.DATA_BACKEND || null,
    timestamp: new Date().toISOString(),
  });
}
