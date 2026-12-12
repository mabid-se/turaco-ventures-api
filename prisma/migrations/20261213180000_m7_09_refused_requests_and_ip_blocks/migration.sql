-- CreateEnum
CREATE TYPE "refusal_reason" AS ENUM ('rate_limit', 'auth_rate_limit', 'turnstile');

-- CreateEnum
CREATE TYPE "ip_block_kind" AS ENUM ('automatic', 'manual');

-- AlterEnum
ALTER TYPE "audit_entity" ADD VALUE 'ip_block';

-- CreateTable
CREATE TABLE "refused_request" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT,
    "country_code" TEXT,
    "country" TEXT,
    "province" TEXT,
    "city" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "reason" "refusal_reason" NOT NULL,

    CONSTRAINT "refused_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ip_block" (
    "id" UUID NOT NULL,
    "ip" TEXT NOT NULL,
    "kind" "ip_block_kind" NOT NULL,
    "reason" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMPTZ(3),
    "ended_at" TIMESTAMPTZ(3),
    "created_by_id" UUID,
    "ended_by_id" UUID,
    "stopped_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ip_block_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "refused_request_created_at_idx" ON "refused_request"("created_at");

-- CreateIndex
CREATE INDEX "refused_request_ip_created_at_idx" ON "refused_request"("ip", "created_at");

-- CreateIndex
CREATE INDEX "ip_block_ip_idx" ON "ip_block"("ip");

-- CreateIndex
CREATE INDEX "ip_block_starts_at_idx" ON "ip_block"("starts_at");

-- AddForeignKey
ALTER TABLE "ip_block" ADD CONSTRAINT "ip_block_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ip_block" ADD CONSTRAINT "ip_block_ended_by_id_fkey" FOREIGN KEY ("ended_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

