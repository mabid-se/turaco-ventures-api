-- M3-05: a trip holds a list of departure (pickup) cities instead of one start city.
-- Prisma's generated version dropped start_city first, which would lose every trip's
-- city, so the column is added, filled from start_city, and only then is start_city dropped.

-- AlterTable
ALTER TABLE "trip" ADD COLUMN "departure_cities" TEXT[];

-- Keep each trip's existing city as its one departure city.
UPDATE "trip" SET "departure_cities" = ARRAY["start_city"];

-- AlterTable
ALTER TABLE "trip" DROP COLUMN "start_city";
