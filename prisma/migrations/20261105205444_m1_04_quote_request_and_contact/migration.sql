-- CreateEnum
CREATE TYPE "lead_status" AS ENUM ('new', 'contacted', 'quoted', 'negotiating', 'won', 'lost');

-- CreateEnum
CREATE TYPE "lead_source" AS ENUM ('website', 'whatsapp', 'call', 'walk_in', 'facebook', 'instagram');

-- CreateEnum
CREATE TYPE "preferred_contact" AS ENUM ('whatsapp', 'call');

-- CreateEnum
CREATE TYPE "lead_request_type" AS ENUM ('trip', 'hotel', 'transport', 'general');

-- CreateEnum
CREATE TYPE "lead_item_kind" AS ENUM ('hotel', 'vehicle');

-- CreateTable
CREATE TABLE "lead" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "preferred_contact" "preferred_contact" NOT NULL DEFAULT 'whatsapp',
    "email" TEXT,
    "city" TEXT,
    "request_type" "lead_request_type" NOT NULL DEFAULT 'trip',
    "trip_id" UUID,
    "departure_id" UUID,
    "destination_id" UUID,
    "destination_text" TEXT,
    "start_city" TEXT,
    "travel_start_date" DATE,
    "travel_end_date" DATE,
    "days" INTEGER,
    "adults" INTEGER NOT NULL DEFAULT 1,
    "children" INTEGER NOT NULL DEFAULT 0,
    "category" "trip_category",
    "source" "lead_source" NOT NULL DEFAULT 'website',
    "status" "lead_status" NOT NULL DEFAULT 'new',
    "assigned_to_id" UUID,
    "user_id" UUID,
    "notes" TEXT,
    "submission_key" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_item" (
    "id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "kind" "lead_item_kind" NOT NULL,
    "hotel_id" UUID,
    "room_type_id" UUID,
    "rooms" INTEGER,
    "vehicle_id" UUID,
    "vehicles" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "lead_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_note" (
    "id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "author_id" UUID,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "lead_note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lead_submission_key_key" ON "lead"("submission_key");

-- CreateIndex
CREATE INDEX "lead_phone_status_idx" ON "lead"("phone", "status");

-- CreateIndex
CREATE INDEX "lead_request_type_idx" ON "lead"("request_type");

-- CreateIndex
CREATE INDEX "lead_travel_start_date_idx" ON "lead"("travel_start_date");

-- CreateIndex
CREATE INDEX "lead_source_idx" ON "lead"("source");

-- CreateIndex
CREATE INDEX "lead_trip_id_idx" ON "lead"("trip_id");

-- CreateIndex
CREATE INDEX "lead_destination_id_idx" ON "lead"("destination_id");

-- CreateIndex
CREATE INDEX "lead_deleted_at_idx" ON "lead"("deleted_at");

-- CreateIndex
CREATE INDEX "lead_item_lead_id_idx" ON "lead_item"("lead_id");

-- CreateIndex
CREATE INDEX "lead_item_hotel_id_idx" ON "lead_item"("hotel_id");

-- CreateIndex
CREATE INDEX "lead_item_room_type_id_idx" ON "lead_item"("room_type_id");

-- CreateIndex
CREATE INDEX "lead_item_vehicle_id_idx" ON "lead_item"("vehicle_id");

-- CreateIndex
CREATE INDEX "lead_note_lead_id_idx" ON "lead_note"("lead_id");

-- AddForeignKey
ALTER TABLE "lead" ADD CONSTRAINT "lead_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead" ADD CONSTRAINT "lead_departure_id_fkey" FOREIGN KEY ("departure_id") REFERENCES "departure"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead" ADD CONSTRAINT "lead_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destination"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_item" ADD CONSTRAINT "lead_item_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_item" ADD CONSTRAINT "lead_item_hotel_id_fkey" FOREIGN KEY ("hotel_id") REFERENCES "hotel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_item" ADD CONSTRAINT "lead_item_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "hotel_room_type"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_item" ADD CONSTRAINT "lead_item_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_note" ADD CONSTRAINT "lead_note_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
