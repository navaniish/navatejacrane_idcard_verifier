-- Collapse UserRole enum to ADMIN only (no SUPER_ADMIN or VIEWER)
UPDATE "users"
SET "role" = 'ADMIN'
WHERE "role"::text <> 'ADMIN';

DO $$ BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'UserRole'
      AND e.enumlabel <> 'ADMIN'
  ) THEN
    CREATE TYPE "UserRole_new" AS ENUM ('ADMIN');
    ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;
    ALTER TABLE "users" ALTER COLUMN "role" TYPE "UserRole_new" USING ('ADMIN'::"UserRole_new");
    ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'ADMIN';
    DROP TYPE "UserRole";
    ALTER TYPE "UserRole_new" RENAME TO "UserRole";
  END IF;
END $$;
