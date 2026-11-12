-- M2-04: the new lead status list and the inbox indexes.
--
-- Part 1: PostgreSQL cannot remove enum values in place, so the old type is
-- renamed, a new one is created under the same name, every row is converted
-- with an explicit mapping, and the old type is dropped. One migration, so it
-- either fully applies or changes nothing.

-- RenameEnum
ALTER TYPE "lead_status" RENAME TO "lead_status_old";

-- CreateEnum
CREATE TYPE "lead_status" AS ENUM ('new', 'in_discussion', 'quoted', 'postponed', 'confirmed', 'no_response', 'not_interested', 'cancelled', 'invalid');

-- AlterTable
ALTER TABLE "lead" ALTER COLUMN "status" DROP DEFAULT;

-- AlterTable (convert every row; `contacted` and `negotiating` merge)
ALTER TABLE "lead"
  ALTER COLUMN "status" TYPE "lead_status"
  USING (
    CASE "status"::text
      WHEN 'contacted' THEN 'in_discussion'
      WHEN 'negotiating' THEN 'in_discussion'
      WHEN 'won' THEN 'confirmed'
      WHEN 'lost' THEN 'not_interested'
      ELSE "status"::text
    END
  )::"lead_status";

-- AlterTable
ALTER TABLE "lead" ALTER COLUMN "status" SET DEFAULT 'new';

-- DropEnum
DROP TYPE "lead_status_old";

-- CreateIndex
CREATE INDEX "lead_status_idx" ON "lead"("status");

-- CreateIndex
CREATE INDEX "lead_created_at_idx" ON "lead"("created_at");

-- CreateIndex
CREATE INDEX "lead_assigned_to_id_idx" ON "lead"("assigned_to_id");

-- CreateIndex
CREATE INDEX "lead_user_id_idx" ON "lead"("user_id");

-- CreateIndex
CREATE INDEX "lead_note_author_id_idx" ON "lead_note"("author_id");
