
-- CreateEnum
CREATE TYPE "booking_request_status" AS ENUM ('pending', 'confirmed', 'cancelled');

-- CreateTable
CREATE TABLE "booking_request" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "trip_id" UUID,
    "hotel_id" UUID,
    "vehicle_id" UUID,
    "travel_start_date" DATE NOT NULL,
    "travel_end_date" DATE,
    "people" INTEGER NOT NULL,
    "notes" TEXT,
    "status" "booking_request_status" NOT NULL DEFAULT 'pending',
    "quotation_id" UUID,
    "cancel_reason" TEXT,
    "cancelled_at" TIMESTAMPTZ(3),
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "booking_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "booking_request_user_id_created_at_idx" ON "booking_request"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "booking_request_status_idx" ON "booking_request"("status");

-- CreateIndex
CREATE INDEX "booking_request_created_at_idx" ON "booking_request"("created_at");

-- CreateIndex
CREATE INDEX "booking_request_trip_id_idx" ON "booking_request"("trip_id");

-- CreateIndex
CREATE INDEX "booking_request_hotel_id_idx" ON "booking_request"("hotel_id");

-- CreateIndex
CREATE INDEX "booking_request_vehicle_id_idx" ON "booking_request"("vehicle_id");

-- CreateIndex
CREATE INDEX "booking_request_quotation_id_idx" ON "booking_request"("quotation_id");

-- AddForeignKey
ALTER TABLE "booking_request" ADD CONSTRAINT "booking_request_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_request" ADD CONSTRAINT "booking_request_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_request" ADD CONSTRAINT "booking_request_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_request" ADD CONSTRAINT "booking_request_hotel_id_fkey" FOREIGN KEY ("hotel_id") REFERENCES "hotel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_request" ADD CONSTRAINT "booking_request_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_request" ADD CONSTRAINT "booking_request_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotation"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- M5-04: exactly one of trip, hotel or vehicle (Prisma does not model checks).
ALTER TABLE "booking_request" ADD CONSTRAINT "booking_request_one_item_check" CHECK (num_nonnulls("trip_id", "hotel_id", "vehicle_id") = 1);
