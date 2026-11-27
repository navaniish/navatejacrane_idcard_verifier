import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function fmtErr(err: unknown) {
  return err instanceof Error ? `${err.name}: ${err.message}` : String(err);
}

export async function GET() {
  const results: Record<string, { ok: boolean; error?: string }> = {};

  try {
    await import("@electric-sql/pglite");
    results.pglite = { ok: true };
  } catch (e) {
    results.pglite = { ok: false, error: fmtErr(e) };
  }

  try {
    await import("pg");
    results.pg = { ok: true };
  } catch (e) {
    results.pg = { ok: false, error: fmtErr(e) };
  }

  try {
    await import("firebase-admin/app");
    results.fbApp = { ok: true };
  } catch (e) {
    results.fbApp = { ok: false, error: fmtErr(e) };
  }

  try {
    await import("firebase-admin/firestore");
    results.fbFirestore = { ok: true };
  } catch (e) {
    results.fbFirestore = { ok: false, error: fmtErr(e) };
  }

  return NextResponse.json({
    ok: true,
    node: process.version,
    vercel: Boolean(process.env.VERCEL),
    hasSessionSecret: Boolean(process.env.SESSION_SECRET),
    hasFirebaseSa: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON),
    dataBackend: process.env.DATA_BACKEND || null,
    imports: results,
    timestamp: new Date().toISOString(),
  });
}
