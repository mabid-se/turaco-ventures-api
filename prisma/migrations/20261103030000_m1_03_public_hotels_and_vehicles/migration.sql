-- CreateEnum
CREATE TYPE "vehicle_type" AS ENUM ('car', 'van', 'jeep', 'coaster', 'bus');

-- CreateTable
CREATE TABLE "hotel_room_type" (
    "id" UUID NOT NULL,
    "hotel_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "hotel_room_type_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hotel_rate" (
    "id" UUID NOT NULL,
    "room_type_id" UUID NOT NULL,
    "price_per_night" INTEGER NOT NULL,
    "valid_from" DATE,
    "valid_to" DATE,
    "season_label" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "hotel_rate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "vehicle_type" NOT NULL,
    "capacity" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "features" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "is_price_public" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_image" (
    "id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "vehicle_image_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_rate" (
    "id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "price_per_day" INTEGER NOT NULL,
    "valid_from" DATE,
    "valid_to" DATE,
    "season_label" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "vehicle_rate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "hotel_room_type_hotel_id_name_key" ON "hotel_room_type"("hotel_id", "name");

-- CreateIndex
CREATE INDEX "hotel_room_type_hotel_id_idx" ON "hotel_room_type"("hotel_id");

-- CreateIndex
CREATE INDEX "hotel_rate_room_type_id_idx" ON "hotel_rate"("room_type_id");

-- CreateIndex
CREATE INDEX "vehicle_type_idx" ON "vehicle"("type");

-- CreateIndex
CREATE INDEX "vehicle_is_published_idx" ON "vehicle"("is_published");

-- CreateIndex
CREATE INDEX "vehicle_deleted_at_idx" ON "vehicle"("deleted_at");

-- CreateIndex
CREATE INDEX "vehicle_image_vehicle_id_idx" ON "vehicle_image"("vehicle_id");

-- CreateIndex
CREATE INDEX "vehicle_rate_vehicle_id_idx" ON "vehicle_rate"("vehicle_id");

-- AddForeignKey
ALTER TABLE "hotel_room_type" ADD CONSTRAINT "hotel_room_type_hotel_id_fkey" FOREIGN KEY ("hotel_id") REFERENCES "hotel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hotel_rate" ADD CONSTRAINT "hotel_rate_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "hotel_room_type"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_image" ADD CONSTRAINT "vehicle_image_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_rate" ADD CONSTRAINT "vehicle_rate_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
