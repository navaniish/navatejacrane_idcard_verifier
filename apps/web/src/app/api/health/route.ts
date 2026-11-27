import { NextResponse } from "next/server";
import { dbQuery } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { getFirebaseAdminServices } from "@/lib/firebase-admin";

export async function GET() {
  let backend: string = "unknown";
  try {
    const env = getEnv();
    backend = env.dataBackend;
    if (env.dataBackend === "firestore") {
      await getFirebaseAdminServices().firestore.collection("system_settings").limit(1).get();
      return NextResponse.json({
        ok: true,
        service: "navateja-driver-id",
        backend: "firestore",
        storage: env.storageDriver,
        projectId: env.firebaseProjectId,
        timestamp: new Date().toISOString(),
      });
    }
    await dbQuery("SELECT 1");
    return NextResponse.json({
      ok: true,
      service: "navateja-driver-id",
      backend: env.dataBackend,
      storage: env.storageDriver,
      projectId: env.firebaseProjectId,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        backend,
        error: error instanceof Error ? error.message : "Health check failed",
      },
      { status: 503 }
    );
  }
}
