-- CreateEnum
CREATE TYPE "trip_category" AS ENUM ('students', 'families', 'honeymoon', 'friends_and_solo', 'corporate', 'visitors_from_abroad', 'custom');

-- CreateEnum
CREATE TYPE "trip_type" AS ENUM ('scheduled', 'flexible', 'both');

-- CreateEnum
CREATE TYPE "trip_meal" AS ENUM ('breakfast', 'lunch', 'dinner');

-- CreateEnum
CREATE TYPE "trip_inclusion_kind" AS ENUM ('included', 'excluded');

-- CreateEnum
CREATE TYPE "departure_status" AS ENUM ('scheduled', 'cancelled', 'completed');

-- CreateTable
CREATE TABLE "trip" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "categories" "trip_category"[],
    "type" "trip_type" NOT NULL,
    "duration_days" INTEGER NOT NULL,
    "start_city" TEXT NOT NULL,
    "schedule_label" TEXT,
    "highlights" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "description" TEXT NOT NULL,
    "base_price" INTEGER NOT NULL,
    "is_price_public" BOOLEAN NOT NULL DEFAULT false,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "trip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_destination" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "destination_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "trip_destination_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_day" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "day_number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "meals" "trip_meal"[] DEFAULT ARRAY[]::"trip_meal"[],
    "overnight_place" TEXT,
    "travel_time" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "trip_day_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_inclusion" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "kind" "trip_inclusion_kind" NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "trip_inclusion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_image" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "trip_image_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departure" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "seats_total" INTEGER NOT NULL,
    "seats_taken" INTEGER NOT NULL DEFAULT 0,
    "price_override" INTEGER,
    "status" "departure_status" NOT NULL DEFAULT 'scheduled',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "departure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "trip_slug_key" ON "trip"("slug");

-- CreateIndex
CREATE INDEX "trip_is_published_idx" ON "trip"("is_published");

-- CreateIndex
CREATE INDEX "trip_is_featured_idx" ON "trip"("is_featured");

-- CreateIndex
CREATE INDEX "trip_deleted_at_idx" ON "trip"("deleted_at");

-- CreateIndex
CREATE INDEX "trip_type_idx" ON "trip"("type");

-- CreateIndex
CREATE INDEX "trip_sort_order_idx" ON "trip"("sort_order");

-- CreateIndex
CREATE INDEX "trip_destination_trip_id_idx" ON "trip_destination"("trip_id");

-- CreateIndex
CREATE INDEX "trip_destination_destination_id_idx" ON "trip_destination"("destination_id");

-- CreateIndex
CREATE UNIQUE INDEX "trip_destination_trip_id_destination_id_key" ON "trip_destination"("trip_id", "destination_id");

-- CreateIndex
CREATE INDEX "trip_day_trip_id_idx" ON "trip_day"("trip_id");

-- CreateIndex
CREATE UNIQUE INDEX "trip_day_trip_id_day_number_key" ON "trip_day"("trip_id", "day_number");

-- CreateIndex
CREATE INDEX "trip_inclusion_trip_id_idx" ON "trip_inclusion"("trip_id");

-- CreateIndex
CREATE INDEX "trip_image_trip_id_idx" ON "trip_image"("trip_id");

-- CreateIndex
CREATE INDEX "departure_trip_id_idx" ON "departure"("trip_id");

-- CreateIndex
CREATE INDEX "departure_start_date_idx" ON "departure"("start_date");

-- CreateIndex
CREATE INDEX "departure_status_idx" ON "departure"("status");

-- AddForeignKey
ALTER TABLE "trip_destination" ADD CONSTRAINT "trip_destination_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_destination" ADD CONSTRAINT "trip_destination_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destination"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_day" ADD CONSTRAINT "trip_day_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_inclusion" ADD CONSTRAINT "trip_inclusion_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_image" ADD CONSTRAINT "trip_image_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departure" ADD CONSTRAINT "departure_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;
