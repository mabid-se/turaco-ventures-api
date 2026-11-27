-- M2-13: lead numbers (`TV YYMM.serial`, serial restarts each Pakistan month)
-- and a kind on lead notes (`history` or `staff`). Additive; nothing is deleted.

-- CreateEnum
CREATE TYPE "lead_note_kind" AS ENUM ('history', 'staff');

-- CreateTable
CREATE TABLE "lead_number_counter" (
    "period" TEXT NOT NULL,
    "last_serial" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lead_number_counter_pkey" PRIMARY KEY ("period")
);

-- AlterTable: add the column empty first, number the existing leads, then require it.
ALTER TABLE "lead" ADD COLUMN "lead_number" TEXT;

-- Existing leads (archived ones too), oldest first within each Pakistan month.
WITH numbered AS (
    SELECT
        "id",
        to_char("created_at" AT TIME ZONE 'Asia/Karachi', 'YYMM') AS "period",
        row_number() OVER (
            PARTITION BY to_char("created_at" AT TIME ZONE 'Asia/Karachi', 'YYMM')
            ORDER BY "created_at", "id"
        ) AS "serial"
    FROM "lead"
)
UPDATE "lead"
SET "lead_number" = 'TV ' || numbered."period" || '.' || numbered."serial"
FROM numbered
WHERE "lead"."id" = numbered."id";

-- The counters carry on from the backfilled serials.
INSERT INTO "lead_number_counter" ("period", "last_serial", "updated_at")
SELECT to_char("created_at" AT TIME ZONE 'Asia/Karachi', 'YYMM'), count(*), now()
FROM "lead"
GROUP BY 1;

ALTER TABLE "lead" ALTER COLUMN "lead_number" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "lead_lead_number_key" ON "lead"("lead_number");

-- AlterTable: every note is `staff` unless the API wrote it.
ALTER TABLE "lead_note" ADD COLUMN "kind" "lead_note_kind" NOT NULL DEFAULT 'staff';

-- Notes the API writes itself start with fixed words (M2-04, M2-08, M2-10, M1 duplicates).
UPDATE "lead_note"
SET "kind" = 'history'
WHERE "text" LIKE 'Status changed from %'
   OR "text" LIKE 'Assigned to %'
   OR "text" LIKE 'Reassigned from %'
   OR "text" LIKE 'Unassigned from %'
   OR "text" LIKE 'The customer sent the same request again on %';
