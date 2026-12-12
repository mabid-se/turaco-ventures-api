-- CreateTable
CREATE TABLE "visit" (
    "id" UUID NOT NULL,
    "visit_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT,
    "country_code" TEXT,
    "country" TEXT,
    "province" TEXT,
    "city" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "path" TEXT NOT NULL,
    "referrer" TEXT,
    "utm_source" TEXT,
    "utm_medium" TEXT,
    "utm_campaign" TEXT,
    "user_agent" TEXT,
    "is_bot" BOOLEAN NOT NULL DEFAULT false,
    "user_id" UUID,

    CONSTRAINT "visit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "visit_visit_id_key" ON "visit"("visit_id");

-- CreateIndex
CREATE INDEX "visit_started_at_idx" ON "visit"("started_at");

-- CreateIndex
CREATE INDEX "visit_ip_idx" ON "visit"("ip");

-- CreateIndex
CREATE INDEX "visit_user_id_idx" ON "visit"("user_id");

-- AddForeignKey
ALTER TABLE "visit" ADD CONSTRAINT "visit_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
