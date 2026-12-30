-- CreateEnum
CREATE TYPE "trip_cost_line_type" AS ENUM ('per_day', 'fuel', 'fixed', 'per_person_day', 'per_person_night', 'per_unit', 'per_person');

-- CreateTable
CREATE TABLE "trip_cost" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "days" INTEGER NOT NULL,
    "paying_guests" INTEGER NOT NULL,
    "staff" INTEGER NOT NULL,
    "vehicles" INTEGER NOT NULL,
    "km_per_litre" INTEGER NOT NULL,
    "petrol_price" INTEGER NOT NULL,
    "used_price" INTEGER,
    "used_price_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "trip_cost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_cost_line" (
    "id" UUID NOT NULL,
    "trip_cost_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "type" "trip_cost_line_type" NOT NULL,
    "label" TEXT NOT NULL,
    "price" INTEGER,
    "km" INTEGER,
    "nights" INTEGER,
    "quantity" INTEGER,
    "paying_guests_only" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "trip_cost_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_cost_city" (
    "id" UUID NOT NULL,
    "trip_cost_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "city" TEXT NOT NULL,
    "extra_km" INTEGER NOT NULL,
    "extra_amount" INTEGER NOT NULL,
    "selling_price" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "trip_cost_city_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_company_price" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "city" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "trip_company_price_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "trip_cost_trip_id_idx" ON "trip_cost"("trip_id");

-- CreateIndex
CREATE UNIQUE INDEX "trip_cost_line_trip_cost_id_position_key" ON "trip_cost_line"("trip_cost_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "trip_cost_city_trip_cost_id_position_key" ON "trip_cost_city"("trip_cost_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "trip_company_price_trip_id_position_key" ON "trip_company_price"("trip_id", "position");

-- AddForeignKey
ALTER TABLE "trip_cost" ADD CONSTRAINT "trip_cost_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_cost_line" ADD CONSTRAINT "trip_cost_line_trip_cost_id_fkey" FOREIGN KEY ("trip_cost_id") REFERENCES "trip_cost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_cost_city" ADD CONSTRAINT "trip_cost_city_trip_cost_id_fkey" FOREIGN KEY ("trip_cost_id") REFERENCES "trip_cost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_company_price" ADD CONSTRAINT "trip_company_price_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

