import crypto from "node:crypto";
import path from "node:path";
import { hashPassword } from "../apps/web/src/lib/crypto";
import { closeDbForTests, dbQuery } from "../apps/web/src/lib/db";
import { getSystemSettings } from "../apps/web/src/lib/settings";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run bootstrap seed script automatically in production.");
  }

  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = `pglite://${path.resolve(process.cwd(), ".data/pglite")}`;
  }

  await getSystemSettings();

  const adminEmail = (process.env.BOOTSTRAP_ADMIN_EMAIL || "").trim().toLowerCase();
  const adminPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD || "";
  const adminName = (process.env.BOOTSTRAP_ADMIN_NAME || "NAVATEJA ADMIN").trim();

  if (!adminEmail || !adminPassword) {
    console.log("System settings verified. Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD to create or update an ADMIN account.");
    await closeDbForTests();
    return;
  }

  const existing = await dbQuery<{ id: string }>(
    `SELECT "id" FROM "users" WHERE LOWER("email") = $1`,
    [adminEmail]
  );

  if (existing.rows[0]) {
    await dbQuery(
      `UPDATE "users" SET "password_hash" = $1, "full_name" = $2, "role" = 'ADMIN'::"UserRole", "is_active" = TRUE, "updated_at" = NOW() WHERE "id" = $3`,
      [await hashPassword(adminPassword), adminName, existing.rows[0].id]
    );
  } else {
    await dbQuery(
      `INSERT INTO "users" ("id", "email", "full_name", "password_hash", "role", "is_active")
       VALUES ($1, $2, $3, $4, 'ADMIN'::"UserRole", TRUE)`,
      [crypto.randomUUID(), adminEmail, adminName, await hashPassword(adminPassword)]
    );
  }

  console.log(`ADMIN account ready for ${adminEmail} (no mock driver records created).`);
  await closeDbForTests();
}

main().catch((err) => {
  console.error("Bootstrap seed failed:", err);
  process.exit(1);
});
