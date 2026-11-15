-- CreateEnum
CREATE TYPE "vendor_type" AS ENUM ('hotel', 'transport', 'guide', 'restaurant', 'campsite', 'activity', 'porter', 'tour_operator', 'other');

-- AlterTable
ALTER TABLE "hotel" ADD COLUMN     "vendor_id" UUID;

-- AlterTable
ALTER TABLE "vehicle" ADD COLUMN     "vendor_id" UUID;

-- CreateTable
CREATE TABLE "vendor" (
    "id" UUID NOT NULL,
    "code_number" SERIAL NOT NULL,
    -- Case-insensitive A to Z ordering for the address book. Prisma cannot
    -- express a column collation, so it is set here: both databases default to
    -- C.UTF-8, which would sort "Bravo" before "alpha". `ORDER BY name` then
    -- follows the requirement "by name A to Z (any case)".
    "name" TEXT COLLATE "en-US-x-icu" NOT NULL,
    "types" "vendor_type"[],
    "contact_person" TEXT,
    "phone" TEXT NOT NULL,
    "secondary_contact_name" TEXT,
    "secondary_phone" TEXT,
    "city" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "vendor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vendor_code_number_key" ON "vendor"("code_number");

-- CreateIndex
CREATE INDEX "vendor_deleted_at_idx" ON "vendor"("deleted_at");

-- CreateIndex
CREATE INDEX "hotel_vendor_id_idx" ON "hotel"("vendor_id");

-- CreateIndex
CREATE INDEX "vehicle_vendor_id_idx" ON "vehicle"("vendor_id");

-- AddForeignKey
ALTER TABLE "hotel" ADD CONSTRAINT "hotel_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle" ADD CONSTRAINT "vehicle_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
