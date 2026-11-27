import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  computeEffectiveDriverStatus,
  createDriverSchema,
  CR80_PORTRAIT_MM,
  formatDriverNumber,
  mapStatusToPublicVerification,
} from "@navateja/validation";
import {
  decryptField,
  encryptField,
  generateOpaqueToken,
  hashPassword,
  hashVerificationToken,
} from "@/lib/crypto";
import { closeDbForTests, dbQuery } from "@/lib/db";
import { resetRateLimitsForTests } from "@/lib/rate-limit";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as refreshPost } from "@/app/api/auth/refresh/route";
import { GET as driversGet, POST as driversPost } from "@/app/api/drivers/route";
import { GET as driverDetailGet, PATCH as driverDetailPatch } from "@/app/api/drivers/[id]/route";
import { POST as deactivatePost } from "@/app/api/drivers/[id]/deactivate/route";
import { POST as revokePost } from "@/app/api/drivers/[id]/revoke/route";
import { POST as rotateQrPost } from "@/app/api/drivers/[id]/qr/rotate/route";
import { GET as photoGet, POST as photoPost } from "@/app/api/drivers/[id]/photo/route";
import { GET as cardPdfGet } from "@/app/api/drivers/[id]/card.pdf/route";
import { GET as verifyGet } from "@/app/api/verify/[token]/route";
import { GET as auditGet } from "@/app/api/audit-logs/route";
import { GET as adminUsersGet, POST as adminUsersPost } from "@/app/api/admin-users/route";
import { PATCH as settingsPatch } from "@/app/api/settings/route";

let tempStorageDir: string;

function makeJsonReq(
  urlPath: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {}
): NextRequest {
  return new NextRequest(`http://localhost:3000${urlPath}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

async function seedUsers(): Promise<{
  adminCookie: string;
  androidAccess: string;
  androidRefresh: string;
}> {
  const pw = "StrongTestPass#2026";
  const hash = await hashPassword(pw);

  await dbQuery(
    `INSERT INTO "users" ("id", "email", "full_name", "password_hash", "role", "is_active") VALUES
     ('22222222-2222-4222-8222-222222222222', 'admin@navateja.test', 'Test Admin', $1, 'ADMIN', TRUE)`,
    [hash]
  );

  const loginWeb = async (email: string) => {
    const res = await loginPost(makeJsonReq("/api/auth/login", "POST", { email, password: pw, clientType: "WEB" }));
    expect(res.status).toBe(200);
    const cookieVal = res.cookies.get("navateja_session")?.value;
    expect(cookieVal).toBeTruthy();
    return `navateja_session=${cookieVal}`;
  };

  const adminCookie = await loginWeb("admin@navateja.test");

  const mobileRes = await loginPost(
    makeJsonReq("/api/auth/login", "POST", {
      email: "admin@navateja.test",
      password: pw,
      clientType: "ANDROID",
    })
  );
  const mobileJson = await mobileRes.json();
  return {
    adminCookie,
    androidAccess: mobileJson.accessToken as string,
    androidRefresh: mobileJson.refreshToken as string,
  };
}

describe("NAVATEJA CRANES ID Verification System", () => {
  beforeAll(async () => {
    tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), "navateja-test-storage-"));
    process.env.DATA_BACKEND = "pglite";
    process.env.STORAGE_DRIVER = "local";
    process.env.DATABASE_URL = "pglite://:memory:";
    process.env.LOCAL_STORAGE_DIR = tempStorageDir;
    process.env.APP_URL = "http://localhost:3000";
    process.env.SESSION_SECRET = "test-session-secret-0123456789abcdef0123456789";
    process.env.TOKEN_PEPPER = "test-token-pepper-0123456789abcdef0123456789";
    process.env.FIELD_ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  });

  beforeEach(async () => {
    resetRateLimitsForTests();
    await dbQuery(`TRUNCATE TABLE "verification_events", "audit_logs", "verification_tokens", "drivers", "sessions", "users", "system_settings" CASCADE`);
  });

  afterAll(async () => {
    await closeDbForTests();
    fs.rmSync(tempStorageDir, { recursive: true, force: true });
  });

  describe("Unit tests: validation, status precedence, crypto, formatting", () => {
    it("computes effective driver status with strict precedence", () => {
      const future = new Date(Date.now() + 86_400_000).toISOString();
      const past = new Date(Date.now() - 86_400_000).toISOString();

      expect(computeEffectiveDriverStatus("ACTIVE", future)).toBe("ACTIVE");
      expect(computeEffectiveDriverStatus("ACTIVE", past)).toBe("EXPIRED");
      expect(computeEffectiveDriverStatus("DEACTIVATED", future)).toBe("DEACTIVATED");
      expect(computeEffectiveDriverStatus("REVOKED", future)).toBe("REVOKED");
      expect(computeEffectiveDriverStatus("REVOKED", past)).toBe("REVOKED");

      expect(mapStatusToPublicVerification("ACTIVE").state).toBe("Valid");
      expect(mapStatusToPublicVerification("EXPIRED").state).toBe("Expired");
      expect(mapStatusToPublicVerification("DEACTIVATED").state).toBe("Revoked / Inactive");
      expect(mapStatusToPublicVerification("REVOKED").state).toBe("Revoked / Inactive");
    });

    it("formats driver numbers and validates schemas", () => {
      expect(formatDriverNumber(1, "", 2)).toBe("01");
      expect(formatDriverNumber(12, "EV-", 3)).toBe("EV-012");

      const bad = createDriverSchema.safeParse({
        fullName: "A",
        employeeNumber: "bad id!",
        bloodGroup: "ZZ",
        mobileNumber: "123",
        validUntil: "not-a-date",
        emergencyContactName: "X",
        emergencyContactPhone: "123",
      });
      expect(bad.success).toBe(false);
    });

    it("generates opaque tokens, salted HMAC hashes, and AES-256-GCM field ciphertexts", () => {
      const t1 = generateOpaqueToken();
      const t2 = generateOpaqueToken();
      expect(t1).not.toBe(t2);
      expect(t1.length).toBeGreaterThanOrEqual(32);
      expect(hashVerificationToken(t1)).toHaveLength(64);

      const secretPhone = "+91-90000-12345";
      const enc = encryptField(secretPhone);
      expect(enc).not.toContain("90000");
      expect(decryptField(enc)).toBe(secretPhone);
    });
  });

  describe("Integration & Security Regression Tests", () => {
    it("enforces server-side RBAC, CSRF checks, and private photo protection", async () => {
      const { adminCookie, androidRefresh } = await seedUsers();

      // Unauthenticated blocked
      const unauth = await driversGet(makeJsonReq("/api/drivers", "GET"));
      expect(unauth.status).toBe(401);

      // Cross-origin CSRF blocked on cookie mutation
      const csrfBlocked = await driversPost(
        makeJsonReq(
          "/api/drivers",
          "POST",
          { fullName: "Test" },
          { cookie: adminCookie, origin: "https://evil.example.com" }
        )
      );
      expect(csrfBlocked.status).toBe(403);

      // Single ADMIN role has full access to admin-users, audit logs, and settings
      const adminUsersAllowed = await adminUsersGet(
        makeJsonReq("/api/admin-users", "GET", undefined, { cookie: adminCookie })
      );
      expect(adminUsersAllowed.status).toBe(200);

      // Legacy SUPER_ADMIN role is rejected by schema validation
      const legacyRoleRejected = await adminUsersPost(
        makeJsonReq(
          "/api/admin-users",
          "POST",
          {
            email: "legacy@navateja.test",
            fullName: "Legacy",
            password: "VeryLongPassword123",
            role: "SUPER_ADMIN",
          },
          { cookie: adminCookie }
        )
      );
      expect(legacyRoleRejected.status).toBe(400);

      const newAdminCreated = await adminUsersPost(
        makeJsonReq(
          "/api/admin-users",
          "POST",
          {
            email: "newadmin@navateja.test",
            fullName: "New Admin",
            password: "VeryLongPassword123",
            role: "ADMIN",
          },
          { cookie: adminCookie }
        )
      );
      expect(newAdminCreated.status).toBe(201);

      const auditAllowed = await auditGet(makeJsonReq("/api/audit-logs", "GET", undefined, { cookie: adminCookie }));
      expect(auditAllowed.status).toBe(200);

      const missingDriver = await driverDetailGet(
        makeJsonReq("/api/drivers/00000000-0000-4000-8000-000000000000", "GET", undefined, { cookie: adminCookie }),
        { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000000" }) }
      );
      expect(missingDriver.status).toBe(404);

      // Android refresh rotation works and invalidates old refresh token
      const refresh1 = await refreshPost(
        makeJsonReq("/api/auth/refresh", "POST", { refreshToken: androidRefresh })
      );
      expect(refresh1.status).toBe(200);
      const refreshReplay = await refreshPost(
        makeJsonReq("/api/auth/refresh", "POST", { refreshToken: androidRefresh })
      );
      expect(refreshReplay.status).toBe(401);
    });

    it("executes full E2E flow: create driver, upload photo, verify QR, rotate, revoke, and export CR80 portrait PDF", async () => {
      const { adminCookie } = await seedUsers();

      // 1. Create driver
      const futureDate = new Date(Date.now() + 180 * 86_400_000).toISOString();
      const createRes = await driversPost(
        makeJsonReq(
          "/api/drivers",
          "POST",
          {
            fullName: "DEMO DRIVER E2E (DEMO DATA — NOT A REAL DRIVER)",
            employeeNumber: "DEMO-E2E-101",
            bloodGroup: "AB+",
            mobileNumber: "0000000101",
            validUntil: futureDate,
            emergencyContactName: "DEMO GUARDIAN",
            emergencyContactPhone: "0000000199",
            notes: "DEMO INTERNAL NOTE",
          },
          { cookie: adminCookie }
        )
      );
      expect(createRes.status).toBe(201);
      const created = (await createRes.json()).driver;
      expect(created.driverNumber).toBe("01");
      expect(created.verificationUrl).toContain("/v/");

      const token1 = created.verificationUrl.split("/v/")[1] as string;

      // 2. Reject invalid fake file upload, accept genuine PNG and strip metadata
      const badForm = new FormData();
      badForm.append("file", new File(["not-an-image-script"], "evil.jpg", { type: "image/jpeg" }));
      const badUploadRes = await photoPost(
        new NextRequest(`http://localhost:3000/api/drivers/${created.id}/photo`, {
          method: "POST",
          headers: { cookie: adminCookie },
          body: badForm,
        }),
        { params: Promise.resolve({ id: created.id }) }
      );
      expect(badUploadRes.status).toBe(400);

      const pngBuf = await sharp({
        create: { width: 240, height: 300, channels: 3, background: { r: 240, g: 245, b: 250 } },
      })
        .png()
        .toBuffer();

      const goodForm = new FormData();
      goodForm.append("file", new File([new Uint8Array(pngBuf)], "driver.png", { type: "image/png" }));
      const goodUploadRes = await photoPost(
        new NextRequest(`http://localhost:3000/api/drivers/${created.id}/photo`, {
          method: "POST",
          headers: { cookie: adminCookie },
          body: goodForm,
        }),
        { params: Promise.resolve({ id: created.id }) }
      );
      expect(goodUploadRes.status).toBe(200);

      // Authenticated photo access works; unauthenticated returns 401
      const unauthPhoto = await photoGet(
        makeJsonReq(`/api/drivers/${created.id}/photo`, "GET"),
        { params: Promise.resolve({ id: created.id }) }
      );
      expect(unauthPhoto.status).toBe(401);

      const authPhoto = await photoGet(
        makeJsonReq(`/api/drivers/${created.id}/photo`, "GET", undefined, { cookie: adminCookie }),
        { params: Promise.resolve({ id: created.id }) }
      );
      expect(authPhoto.status).toBe(200);
      expect(authPhoto.headers.get("content-type")).toBe("image/jpeg");

      // 3. Public verification returns Valid driver details without leaking private PII
      const verify1 = await verifyGet(
        makeJsonReq(`/api/verify/${token1}`, "GET", undefined, { "x-forwarded-for": "10.1.1.1" }),
        { params: Promise.resolve({ token: token1 }) }
      );
      expect(verify1.status).toBe(200);
      const verify1Json = await verify1.json();
      expect(verify1Json.state).toBe("Valid");
      expect(verify1Json.driver.driverNumber).toBe("01");
      expect(verify1Json.driver.employeeNumber).toBe("DEMO-E2E-101");
      expect(verify1Json.driver.bloodGroup).toBe("AB+");
      const rawJson = JSON.stringify(verify1Json);
      expect(rawJson).not.toContain("0000000101"); // private mobile number not leaked
      expect(rawJson).not.toContain("DEMO GUARDIAN"); // emergency contact not leaked
      expect(rawJson).not.toContain("DEMO INTERNAL NOTE"); // private internal notes not leaked

      // 4. Generate CR80 Portrait PDF and verify physical dimensions (53.98 mm x 85.60 mm, 2 pages)
      const pdfRes = await cardPdfGet(
        makeJsonReq(`/api/drivers/${created.id}/card.pdf`, "GET", undefined, { cookie: adminCookie }),
        { params: Promise.resolve({ id: created.id }) }
      );
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.headers.get("content-type")).toBe("application/pdf");
      const pdfBytes = Buffer.from(await pdfRes.arrayBuffer());
      expect(pdfBytes.subarray(0, 5).toString("utf8")).toBe("%PDF-");

      const parsedPdf = await PDFDocument.load(pdfBytes);
      expect(parsedPdf.getPageCount()).toBe(2);
      const page0 = parsedPdf.getPage(0).getSize();
      const expectedW = (CR80_PORTRAIT_MM.width * 72) / 25.4;
      const expectedH = (CR80_PORTRAIT_MM.height * 72) / 25.4;
      expect(Math.abs(page0.width - expectedW)).toBeLessThan(1.5);
      expect(Math.abs(page0.height - expectedH)).toBeLessThan(1.5);
      expect(page0.height).toBeGreaterThan(page0.width); // Strictly PORTRAIT!

      // 5. Rotate QR -> old token invalidated, new token valid
      const rotateRes = await rotateQrPost(
        makeJsonReq(`/api/drivers/${created.id}/qr/rotate`, "POST", { reason: "Lost card" }, { cookie: adminCookie }),
        { params: Promise.resolve({ id: created.id }) }
      );
      expect(rotateRes.status).toBe(200);
      const token2 = (await rotateRes.json()).verificationUrl.split("/v/")[1] as string;
      expect(token2).not.toBe(token1);

      const verifyOld = await verifyGet(
        makeJsonReq(`/api/verify/${token1}`, "GET", undefined, { "x-forwarded-for": "10.1.1.2" }),
        { params: Promise.resolve({ token: token1 }) }
      );
      expect(verifyOld.status).toBe(404);
      expect((await verifyOld.json()).state).toBe("Revoked / Inactive");

      const verifyNew = await verifyGet(
        makeJsonReq(`/api/verify/${token2}`, "GET", undefined, { "x-forwarded-for": "10.1.1.3" }),
        { params: Promise.resolve({ token: token2 }) }
      );
      expect(verifyNew.status).toBe(200);
      expect((await verifyNew.json()).state).toBe("Valid");

      // 6. Deactivate & Revoke transitions
      const deactRes = await deactivatePost(
        makeJsonReq(`/api/drivers/${created.id}/deactivate`, "POST", { reason: "On leave" }, { cookie: adminCookie }),
        { params: Promise.resolve({ id: created.id }) }
      );
      expect(deactRes.status).toBe(200);

      const verifyDeact = await verifyGet(
        makeJsonReq(`/api/verify/${token2}`, "GET", undefined, { "x-forwarded-for": "10.1.1.4" }),
        { params: Promise.resolve({ token: token2 }) }
      );
      expect((await verifyDeact.json()).state).toBe("Revoked / Inactive");

      const revokeRes = await revokePost(
        makeJsonReq(`/api/drivers/${created.id}/revoke`, "POST", { reason: "Terminated" }, { cookie: adminCookie }),
        { params: Promise.resolve({ id: created.id }) }
      );
      expect(revokeRes.status).toBe(200);

      // 7. Expired validity date check
      const reactivateExpired = await driverDetailPatch(
        makeJsonReq(
          `/api/drivers/${created.id}`,
          "PATCH",
          { status: "ACTIVE", validUntil: new Date(Date.now() - 86_400_000).toISOString() },
          { cookie: adminCookie }
        ),
        { params: Promise.resolve({ id: created.id }) }
      );
      expect(reactivateExpired.status).toBe(200);
      const rotatedAfter = await driverDetailGet(
        makeJsonReq(`/api/drivers/${created.id}`, "GET", undefined, { cookie: adminCookie }),
        { params: Promise.resolve({ id: created.id }) }
      );
      const token3 = (await rotatedAfter.json()).driver.verificationUrl.split("/v/")[1] as string;
      const verifyExpired = await verifyGet(
        makeJsonReq(`/api/verify/${token3}`, "GET", undefined, { "x-forwarded-for": "10.1.1.5" }),
        { params: Promise.resolve({ token: token3 }) }
      );
      expect((await verifyExpired.json()).state).toBe("Expired");

      // 8. Rate limiting on /api/verify/:token (30 req/min/IP)
      for (let i = 0; i < 30; i++) {
        const r = await verifyGet(
          makeJsonReq(`/api/verify/${token3}`, "GET", undefined, { "x-forwarded-for": "10.9.9.9" }),
          { params: Promise.resolve({ token: token3 }) }
        );
        expect(r.status).toBe(200);
      }
      const rateBlocked = await verifyGet(
        makeJsonReq(`/api/verify/${token3}`, "GET", undefined, { "x-forwarded-for": "10.9.9.9" }),
        { params: Promise.resolve({ token: token3 }) }
      );
      expect(rateBlocked.status).toBe(429);

      // 9. Audit logs captured all lifecycle actions
      const auditRes = await auditGet(
        makeJsonReq("/api/audit-logs", "GET", undefined, { cookie: adminCookie })
      );
      expect(auditRes.status).toBe(200);
      const actions = ((await auditRes.json()).items as { action: string }[]).map((x) => x.action);
      expect(actions).toContain("DRIVER_CREATED");
      expect(actions).toContain("DRIVER_PHOTO_UPDATED");
      expect(actions).toContain("QR_ROTATED");
      expect(actions).toContain("DRIVER_DEACTIVATED");
      expect(actions).toContain("DRIVER_REVOKED");
    });
  });
});
