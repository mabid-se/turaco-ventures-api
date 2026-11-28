-- M2-14 profile fields and avatars. Additive: seven nullable user columns.
-- `preferred_contact` reuses the enum the leads already use (whatsapp, call).

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "city" TEXT,
ADD COLUMN     "date_of_birth" DATE,
ADD COLUMN     "emergency_contact_name" TEXT,
ADD COLUMN     "emergency_contact_phone" TEXT,
ADD COLUMN     "last_sign_in_at" TIMESTAMPTZ(3),
ADD COLUMN     "preferred_contact" "preferred_contact",
ADD COLUMN     "second_phone" TEXT;

-- Backfill: the last sign-in of an existing user is their newest session, if any.
UPDATE "user" AS u
SET "last_sign_in_at" = s.newest
FROM (
  SELECT "user_id", MAX("created_at") AS newest
  FROM "session"
  GROUP BY "user_id"
) AS s
WHERE s."user_id" = u."id";
