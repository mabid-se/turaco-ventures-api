-- CreateEnum
CREATE TYPE "trip_run_status" AS ENUM ('planned', 'ongoing', 'completed', 'cancelled');

-- CreateTable
CREATE TABLE "trip_run" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" "trip_run_status" NOT NULL DEFAULT 'planned',
    "customer_name" TEXT NOT NULL,
    "people_count" INTEGER NOT NULL,
    "notes" TEXT,
    "trip_id" UUID,
    "departure_id" UUID,
    "quotation_id" UUID,
    "user_id" UUID,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "trip_run_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "trip_run_trip_id_idx" ON "trip_run"("trip_id");

-- CreateIndex
CREATE INDEX "trip_run_departure_id_idx" ON "trip_run"("departure_id");

-- CreateIndex
CREATE INDEX "trip_run_quotation_id_idx" ON "trip_run"("quotation_id");

-- CreateIndex
CREATE INDEX "trip_run_user_id_idx" ON "trip_run"("user_id");

-- CreateIndex
CREATE INDEX "trip_run_created_by_id_idx" ON "trip_run"("created_by_id");

-- CreateIndex
CREATE INDEX "trip_run_status_idx" ON "trip_run"("status");

-- CreateIndex
CREATE INDEX "trip_run_start_date_idx" ON "trip_run"("start_date");

-- CreateIndex
CREATE INDEX "trip_run_deleted_at_idx" ON "trip_run"("deleted_at");

-- AddForeignKey
ALTER TABLE "trip_run" ADD CONSTRAINT "trip_run_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_run" ADD CONSTRAINT "trip_run_departure_id_fkey" FOREIGN KEY ("departure_id") REFERENCES "departure"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_run" ADD CONSTRAINT "trip_run_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_run" ADD CONSTRAINT "trip_run_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_run" ADD CONSTRAINT "trip_run_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- M6-01: rules Prisma does not model.
ALTER TABLE "trip_run" ADD CONSTRAINT "trip_run_dates_check" CHECK ("end_date" >= "start_date");
ALTER TABLE "trip_run" ADD CONSTRAINT "trip_run_people_check" CHECK ("people_count" > 0);

-- One live run per quotation and per departure (archived runs do not count; Q2 A, Q3 A).
CREATE UNIQUE INDEX "trip_run_quotation_live_key" ON "trip_run"("quotation_id") WHERE "deleted_at" IS NULL AND "quotation_id" IS NOT NULL;
CREATE UNIQUE INDEX "trip_run_departure_live_key" ON "trip_run"("departure_id") WHERE "deleted_at" IS NULL AND "departure_id" IS NOT NULL;
