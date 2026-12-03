
-- CreateEnum
CREATE TYPE "review_status" AS ENUM ('pending', 'published', 'rejected');

-- CreateTable
CREATE TABLE "review" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "trip_id" UUID,
    "rating" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "travel_month" TEXT,
    "status" "review_status" NOT NULL DEFAULT 'pending',
    "rejection_reason" TEXT,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "moderated_by_id" UUID,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "review_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "review_user_id_created_at_idx" ON "review"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "review_trip_id_idx" ON "review"("trip_id");

-- CreateIndex
CREATE INDEX "review_status_published_at_idx" ON "review"("status", "published_at");

-- CreateIndex
CREATE INDEX "review_is_featured_idx" ON "review"("is_featured");

-- AddForeignKey
ALTER TABLE "review" ADD CONSTRAINT "review_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review" ADD CONSTRAINT "review_moderated_by_id_fkey" FOREIGN KEY ("moderated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review" ADD CONSTRAINT "review_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- M5-07: rules Prisma does not model.
ALTER TABLE "review" ADD CONSTRAINT "review_rating_check" CHECK ("rating" BETWEEN 1 AND 5);

-- One live review per customer per trip, and one live general review (deleted rows do not count).
CREATE UNIQUE INDEX "review_user_trip_live_key" ON "review"("user_id", "trip_id") WHERE "deleted_at" IS NULL AND "trip_id" IS NOT NULL;
CREATE UNIQUE INDEX "review_user_general_live_key" ON "review"("user_id") WHERE "deleted_at" IS NULL AND "trip_id" IS NULL;
