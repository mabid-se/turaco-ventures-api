-- CreateTable
CREATE TABLE "google_contact" (
    "id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "resource_name" TEXT,
    "reserved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "google_contact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "google_contact_phone_key" ON "google_contact"("phone");
