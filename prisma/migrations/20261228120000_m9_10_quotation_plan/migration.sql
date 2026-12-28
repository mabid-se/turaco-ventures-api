-- AlterTable
ALTER TABLE "quotation" ADD COLUMN     "adults" INTEGER,
ADD COLUMN     "children" INTEGER,
ADD COLUMN     "departure_city" TEXT,
ADD COLUMN     "title" TEXT;

-- CreateTable
CREATE TABLE "quotation_day" (
    "id" UUID NOT NULL,
    "quotation_id" UUID NOT NULL,
    "day_number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL DEFAULT '',
    "meals" "trip_meal"[] DEFAULT ARRAY[]::"trip_meal"[],
    "overnight_place" TEXT,
    "travel_time" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "quotation_day_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_inclusion" (
    "id" UUID NOT NULL,
    "quotation_id" UUID NOT NULL,
    "kind" "trip_inclusion_kind" NOT NULL,
    "text" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "quotation_inclusion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "quotation_day_quotation_id_day_number_key" ON "quotation_day"("quotation_id", "day_number");

-- CreateIndex
CREATE INDEX "quotation_inclusion_quotation_id_idx" ON "quotation_inclusion"("quotation_id");

-- AddForeignKey
ALTER TABLE "quotation_day" ADD CONSTRAINT "quotation_day_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_inclusion" ADD CONSTRAINT "quotation_inclusion_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

