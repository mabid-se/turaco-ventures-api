-- CreateEnum
CREATE TYPE "quotation_type" AS ENUM ('trip', 'hotel', 'transport', 'custom');

-- CreateEnum
CREATE TYPE "quotation_level" AS ENUM ('quick', 'detailed');

-- CreateEnum
CREATE TYPE "quotation_status" AS ENUM ('draft', 'sent', 'accepted', 'rejected', 'expired');

-- CreateEnum
CREATE TYPE "quotation_item_kind" AS ENUM ('hotel', 'vehicle', 'trip', 'extra');

-- CreateTable
CREATE TABLE "quotation_number_counter" (
    "year" TEXT NOT NULL,
    "last_serial" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "quotation_number_counter_pkey" PRIMARY KEY ("year")
);

-- CreateTable
CREATE TABLE "quotation" (
    "id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "lead_id" UUID NOT NULL,
    "user_id" UUID,
    "created_by_id" UUID NOT NULL,
    "type" "quotation_type" NOT NULL,
    "level" "quotation_level" NOT NULL,
    "status" "quotation_status" NOT NULL DEFAULT 'draft',
    "travel_start_date" DATE,
    "valid_until" DATE NOT NULL,
    "subtotal" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL,
    "cost_total" INTEGER,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "quotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_item" (
    "id" UUID NOT NULL,
    "quotation_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" "quotation_item_kind" NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" INTEGER NOT NULL,
    "line_total" INTEGER NOT NULL,
    "unit_cost" INTEGER,
    "has_choices" BOOLEAN NOT NULL DEFAULT true,
    "room_type_id" UUID,
    "rooms" INTEGER,
    "nights" INTEGER,
    "vehicle_id" UUID,
    "vehicles" INTEGER,
    "days" INTEGER,
    "trip_id" UUID,
    "departure_id" UUID,
    "adults" INTEGER,
    "children" INTEGER,
    "staff_unit_price" INTEGER,
    "child_unit_price" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "quotation_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "quotation_number_key" ON "quotation"("number");

-- CreateIndex
CREATE INDEX "quotation_lead_id_idx" ON "quotation"("lead_id");

-- CreateIndex
CREATE INDEX "quotation_status_idx" ON "quotation"("status");

-- CreateIndex
CREATE INDEX "quotation_created_at_idx" ON "quotation"("created_at");

-- CreateIndex
CREATE INDEX "quotation_user_id_idx" ON "quotation"("user_id");

-- CreateIndex
CREATE INDEX "quotation_created_by_id_idx" ON "quotation"("created_by_id");

-- CreateIndex
CREATE INDEX "quotation_item_quotation_id_idx" ON "quotation_item"("quotation_id");

-- CreateIndex
CREATE INDEX "quotation_item_room_type_id_idx" ON "quotation_item"("room_type_id");

-- CreateIndex
CREATE INDEX "quotation_item_vehicle_id_idx" ON "quotation_item"("vehicle_id");

-- CreateIndex
CREATE INDEX "quotation_item_trip_id_idx" ON "quotation_item"("trip_id");

-- CreateIndex
CREATE INDEX "quotation_item_departure_id_idx" ON "quotation_item"("departure_id");

-- AddForeignKey
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_item" ADD CONSTRAINT "quotation_item_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_item" ADD CONSTRAINT "quotation_item_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "hotel_room_type"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_item" ADD CONSTRAINT "quotation_item_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_item" ADD CONSTRAINT "quotation_item_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_item" ADD CONSTRAINT "quotation_item_departure_id_fkey" FOREIGN KEY ("departure_id") REFERENCES "departure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
