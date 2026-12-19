-- AlterTable
ALTER TABLE "destination" ADD COLUMN     "created_by_id" UUID;

-- AlterTable
ALTER TABLE "hotel" ADD COLUMN     "created_by_id" UUID;

-- AlterTable
ALTER TABLE "trip" ADD COLUMN     "created_by_id" UUID;

-- AlterTable
ALTER TABLE "vehicle" ADD COLUMN     "created_by_id" UUID;

-- CreateIndex
CREATE INDEX "destination_created_by_id_idx" ON "destination"("created_by_id");

-- CreateIndex
CREATE INDEX "hotel_created_by_id_idx" ON "hotel"("created_by_id");

-- CreateIndex
CREATE INDEX "trip_created_by_id_idx" ON "trip"("created_by_id");

-- CreateIndex
CREATE INDEX "vehicle_created_by_id_idx" ON "vehicle"("created_by_id");

-- AddForeignKey
ALTER TABLE "destination" ADD CONSTRAINT "destination_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hotel" ADD CONSTRAINT "hotel_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip" ADD CONSTRAINT "trip_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle" ADD CONSTRAINT "vehicle_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
