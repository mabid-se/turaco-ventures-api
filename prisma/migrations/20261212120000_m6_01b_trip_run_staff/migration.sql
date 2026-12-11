-- CreateTable
CREATE TABLE "trip_run_staff" (
    "id" UUID NOT NULL,
    "trip_run_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "added_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "trip_run_staff_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "trip_run_staff_trip_run_id_deleted_at_idx" ON "trip_run_staff"("trip_run_id", "deleted_at");

-- CreateIndex
CREATE INDEX "trip_run_staff_user_id_deleted_at_idx" ON "trip_run_staff"("user_id", "deleted_at");

-- CreateIndex
CREATE INDEX "trip_run_staff_added_by_id_idx" ON "trip_run_staff"("added_by_id");

-- AddForeignKey
ALTER TABLE "trip_run_staff" ADD CONSTRAINT "trip_run_staff_trip_run_id_fkey" FOREIGN KEY ("trip_run_id") REFERENCES "trip_run"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_run_staff" ADD CONSTRAINT "trip_run_staff_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_run_staff" ADD CONSTRAINT "trip_run_staff_added_by_id_fkey" FOREIGN KEY ("added_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- M6-01b: one live row per run and person (a removed person keeps their old row).
CREATE UNIQUE INDEX "trip_run_staff_live_key" ON "trip_run_staff"("trip_run_id", "user_id") WHERE "deleted_at" IS NULL;

-- AC-6 (Q3 A): put each live run's operations creator on its staff list, so
-- nobody loses access to the runs they created before this slice.
INSERT INTO "trip_run_staff" ("id", "trip_run_id", "user_id", "added_by_id")
SELECT gen_random_uuid(), r."id", r."created_by_id", r."created_by_id"
FROM "trip_run" r
JOIN "user" u ON u."id" = r."created_by_id"
WHERE r."deleted_at" IS NULL AND u."role" = 'operations';
