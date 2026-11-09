-- CreateEnum
CREATE TYPE "season_month_state" AS ENUM ('best', 'possible', 'closed');

-- AlterTable
-- `travel_tips` changes from text to text[] without losing data. The owner
-- decided (November 9th, 2026) that non-empty existing text becomes a one-item
-- list. Existing destinations get all twelve months as `possible`.
ALTER TABLE "destination" ADD COLUMN     "season_months" "season_month_state"[] DEFAULT ARRAY['possible', 'possible', 'possible', 'possible', 'possible', 'possible', 'possible', 'possible', 'possible', 'possible', 'possible', 'possible']::"season_month_state"[],
ADD COLUMN     "travel_tips_list" TEXT[] DEFAULT ARRAY[]::TEXT[];

UPDATE "destination"
SET "travel_tips_list" = ARRAY["travel_tips"]
WHERE "travel_tips" IS NOT NULL AND btrim("travel_tips") <> '';

ALTER TABLE "destination" DROP COLUMN "travel_tips";
ALTER TABLE "destination" RENAME COLUMN "travel_tips_list" TO "travel_tips";

-- AlterTable
ALTER TABLE "destination_image" ADD COLUMN     "caption" TEXT;

-- AlterTable
ALTER TABLE "attraction" ADD COLUMN     "sort_order" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "hotel_image" ADD COLUMN     "caption" TEXT;

-- AlterTable
ALTER TABLE "trip_image" ADD COLUMN     "caption" TEXT;

-- AlterTable
ALTER TABLE "vehicle_image" ADD COLUMN     "caption" TEXT;

-- CreateTable
CREATE TABLE "trip_day_stop" (
    "id" UUID NOT NULL,
    "trip_day_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "time" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "trip_day_stop_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "trip_day_stop_trip_day_id_idx" ON "trip_day_stop"("trip_day_id");

-- AddForeignKey
ALTER TABLE "trip_day_stop" ADD CONSTRAINT "trip_day_stop_trip_day_id_fkey" FOREIGN KEY ("trip_day_id") REFERENCES "trip_day"("id") ON DELETE CASCADE ON UPDATE CASCADE;
