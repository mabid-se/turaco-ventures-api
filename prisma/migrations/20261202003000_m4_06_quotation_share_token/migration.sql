-- AlterTable
ALTER TABLE "quotation" ADD COLUMN     "share_token" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "quotation_share_token_key" ON "quotation"("share_token");
