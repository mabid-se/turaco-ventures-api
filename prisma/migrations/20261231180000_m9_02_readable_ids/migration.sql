-- M9-02: readable ids in addresses. A slug on hotels and vehicles, a yearly
-- number on trip runs, booking requests and expenses, and one counter table for
-- each kind of number. It only adds; nothing is deleted.

-- CreateTable
CREATE TABLE "trip_run_number_counter" (
    "year" TEXT NOT NULL,
    "last_serial" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "trip_run_number_counter_pkey" PRIMARY KEY ("year")
);

-- CreateTable
CREATE TABLE "booking_request_number_counter" (
    "year" TEXT NOT NULL,
    "last_serial" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "booking_request_number_counter_pkey" PRIMARY KEY ("year")
);

-- CreateTable
CREATE TABLE "expense_number_counter" (
    "year" TEXT NOT NULL,
    "last_serial" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "expense_number_counter_pkey" PRIMARY KEY ("year")
);

-- AlterTable: add the columns empty first, fill in the saved rows, then require them.
ALTER TABLE "hotel" ADD COLUMN "slug" TEXT;
ALTER TABLE "vehicle" ADD COLUMN "slug" TEXT;
ALTER TABLE "trip_run" ADD COLUMN "number" TEXT;
ALTER TABLE "booking_request" ADD COLUMN "number" TEXT;
ALTER TABLE "expense" ADD COLUMN "number" TEXT;

-- Saved hotels and vehicles, archived ones too, oldest first. The same rules as
-- src/common/slug/slug.logic.ts: `new` and `creators` are reserved, and a name
-- that is taken gets the lowest free number.
DO $$
DECLARE
    item_table TEXT;
    item RECORD;
    base TEXT;
    candidate TEXT;
    suffix INTEGER;
    taken BOOLEAN;
BEGIN
    FOREACH item_table IN ARRAY ARRAY['hotel', 'vehicle'] LOOP
        FOR item IN EXECUTE format('SELECT "id", "name" FROM %I ORDER BY "created_at", "id"', item_table) LOOP
            base := regexp_replace(normalize(item."name", NFKD), '[\u0300-\u036f]', '', 'g');
            base := trim(BOTH '-' FROM regexp_replace(lower(base), '[^a-z0-9]+', '-', 'g'));
            base := rtrim(left(base, 80), '-');
            IF base = '' THEN
                base := item_table;
            END IF;

            candidate := base;
            suffix := 1;
            LOOP
                EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I WHERE "slug" = $1)', item_table)
                    INTO taken USING candidate;
                EXIT WHEN NOT taken AND candidate NOT IN ('new', 'creators');
                suffix := suffix + 1;
                candidate := rtrim(left(base, 79 - length(suffix::TEXT)), '-') || '-' || suffix;
            END LOOP;

            EXECUTE format('UPDATE %I SET "slug" = $1 WHERE "id" = $2', item_table)
                USING candidate, item."id";
        END LOOP;
    END LOOP;
END $$;

-- Saved rows of "trip_run", archived ones too, oldest first within each Pakistan year.
WITH numbered AS (
    SELECT
        "id",
        to_char("created_at" AT TIME ZONE 'Asia/Karachi', 'YYYY') AS "year",
        row_number() OVER (
            PARTITION BY to_char("created_at" AT TIME ZONE 'Asia/Karachi', 'YYYY')
            ORDER BY "created_at", "id"
        )::TEXT AS "serial"
    FROM "trip_run"
)
UPDATE "trip_run"
SET "number" = 'TR-' || numbered."year" || '-'
    || lpad(numbered."serial", greatest(4, length(numbered."serial")), '0')
FROM numbered
WHERE "trip_run"."id" = numbered."id";

-- The counter carries on from the filled-in numbers.
INSERT INTO "trip_run_number_counter" ("year", "last_serial", "updated_at")
SELECT to_char("created_at" AT TIME ZONE 'Asia/Karachi', 'YYYY'), count(*), now()
FROM "trip_run"
GROUP BY 1;

-- Saved rows of "booking_request", archived ones too, oldest first within each Pakistan year.
WITH numbered AS (
    SELECT
        "id",
        to_char("created_at" AT TIME ZONE 'Asia/Karachi', 'YYYY') AS "year",
        row_number() OVER (
            PARTITION BY to_char("created_at" AT TIME ZONE 'Asia/Karachi', 'YYYY')
            ORDER BY "created_at", "id"
        )::TEXT AS "serial"
    FROM "booking_request"
)
UPDATE "booking_request"
SET "number" = 'BR-' || numbered."year" || '-'
    || lpad(numbered."serial", greatest(4, length(numbered."serial")), '0')
FROM numbered
WHERE "booking_request"."id" = numbered."id";

-- The counter carries on from the filled-in numbers.
INSERT INTO "booking_request_number_counter" ("year", "last_serial", "updated_at")
SELECT to_char("created_at" AT TIME ZONE 'Asia/Karachi', 'YYYY'), count(*), now()
FROM "booking_request"
GROUP BY 1;

-- Saved rows of "expense", archived ones too, oldest first within each Pakistan year.
WITH numbered AS (
    SELECT
        "id",
        to_char("created_at" AT TIME ZONE 'Asia/Karachi', 'YYYY') AS "year",
        row_number() OVER (
            PARTITION BY to_char("created_at" AT TIME ZONE 'Asia/Karachi', 'YYYY')
            ORDER BY "created_at", "id"
        )::TEXT AS "serial"
    FROM "expense"
)
UPDATE "expense"
SET "number" = 'EX-' || numbered."year" || '-'
    || lpad(numbered."serial", greatest(4, length(numbered."serial")), '0')
FROM numbered
WHERE "expense"."id" = numbered."id";

-- The counter carries on from the filled-in numbers.
INSERT INTO "expense_number_counter" ("year", "last_serial", "updated_at")
SELECT to_char("created_at" AT TIME ZONE 'Asia/Karachi', 'YYYY'), count(*), now()
FROM "expense"
GROUP BY 1;

ALTER TABLE "hotel" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "vehicle" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "trip_run" ALTER COLUMN "number" SET NOT NULL;
ALTER TABLE "booking_request" ALTER COLUMN "number" SET NOT NULL;
ALTER TABLE "expense" ALTER COLUMN "number" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "hotel_slug_key" ON "hotel"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_slug_key" ON "vehicle"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "trip_run_number_key" ON "trip_run"("number");

-- CreateIndex
CREATE UNIQUE INDEX "booking_request_number_key" ON "booking_request"("number");

-- CreateIndex
CREATE UNIQUE INDEX "expense_number_key" ON "expense"("number");
