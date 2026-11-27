import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function fmtErr(err: unknown) {
  return err instanceof Error ? `${err.name}: ${err.message}\n${err.stack ?? ""}` : String(err);
}

export async function GET() {
  const results: Record<string, { ok: boolean; error?: string }> = {};

  const checks: Array<[string, () => Promise<unknown>]> = [
    ["fbAuth", () => import("firebase-admin/auth")],
    ["fbStorage", () => import("firebase-admin/storage")],
    ["env", () => import("@/lib/env")],
    ["firebaseAdmin", () => import("@/lib/firebase-admin")],
    ["db", () => import("@/lib/db")],
    ["auth", () => import("@/lib/auth")],
  ];

  for (const [name, fn] of checks) {
    try {
      await fn();
      results[name] = { ok: true };
    } catch (e) {
      results[name] = { ok: false, error: fmtErr(e) };
    }
  }

  return NextResponse.json({
    ok: true,
    node: process.version,
    results,
    timestamp: new Date().toISOString(),
  });
}
