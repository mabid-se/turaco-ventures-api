-- CreateEnum
CREATE TYPE "payment_method" AS ENUM ('cash', 'bank_transfer', 'mobile_wallet', 'cheque', 'other');

-- CreateTable
CREATE TABLE "payment" (
    "id" UUID NOT NULL,
    "trip_run_id" UUID NOT NULL,
    "receipt_number" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" "payment_method" NOT NULL,
    "paid_at" TIMESTAMPTZ(3) NOT NULL,
    "reference" TEXT,
    "note" TEXT,
    "received_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receipt_number_counter" (
    "year" TEXT NOT NULL,
    "last_serial" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "receipt_number_counter_pkey" PRIMARY KEY ("year")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_receipt_number_key" ON "payment"("receipt_number");

-- CreateIndex
CREATE INDEX "payment_trip_run_id_paid_at_idx" ON "payment"("trip_run_id", "paid_at");

-- CreateIndex
CREATE INDEX "payment_received_by_id_idx" ON "payment"("received_by_id");

-- CreateIndex
CREATE INDEX "payment_deleted_at_idx" ON "payment"("deleted_at");

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_trip_run_id_fkey" FOREIGN KEY ("trip_run_id") REFERENCES "trip_run"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_received_by_id_fkey" FOREIGN KEY ("received_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- M6-03: a rule Prisma does not model.
ALTER TABLE "payment" ADD CONSTRAINT "payment_amount_check" CHECK ("amount" > 0);
