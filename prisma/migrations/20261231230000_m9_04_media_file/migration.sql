-- M9-04: the gallery's list of files. Only adds.

-- CreateEnum
CREATE TYPE "media_type" AS ENUM ('photo', 'video');

-- AlterEnum
ALTER TYPE "audit_entity" ADD VALUE 'media_file';

-- CreateTable
CREATE TABLE "media_file" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "type" "media_type" NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "caption" TEXT,
    "uploaded_at" TIMESTAMPTZ(3) NOT NULL,
    "uploaded_by_id" UUID,
    "hidden_at" TIMESTAMPTZ(3),
    "missing_at" TIMESTAMPTZ(3),
    "removed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "media_file_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "media_file_key_key" ON "media_file"("key");

-- CreateIndex
CREATE INDEX "media_file_uploaded_at_idx" ON "media_file"("uploaded_at");

-- CreateIndex
CREATE INDEX "media_file_uploaded_by_id_idx" ON "media_file"("uploaded_by_id");

-- AddForeignKey
ALTER TABLE "media_file" ADD CONSTRAINT "media_file_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
