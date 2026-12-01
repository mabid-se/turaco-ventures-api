-- AlterTable
ALTER TABLE "quotation" ADD COLUMN     "decided_at" TIMESTAMPTZ(3),
ADD COLUMN     "sent_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "quotation_status_valid_until_idx" ON "quotation"("status", "valid_until");
