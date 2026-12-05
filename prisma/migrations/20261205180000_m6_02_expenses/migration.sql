-- CreateEnum
CREATE TYPE "expense_payment_method" AS ENUM ('cash', 'transaction');

-- CreateTable
CREATE TABLE "expense_category" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "expense_category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense" (
    "id" UUID NOT NULL,
    "trip_run_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "payment_method" "expense_payment_method" NOT NULL,
    "spent_at" TIMESTAMPTZ(3) NOT NULL,
    "note" TEXT,
    "receipt_url" TEXT,
    "added_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "expense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expense_trip_run_id_spent_at_idx" ON "expense"("trip_run_id", "spent_at");

-- CreateIndex
CREATE INDEX "expense_category_id_idx" ON "expense"("category_id");

-- CreateIndex
CREATE INDEX "expense_added_by_id_idx" ON "expense"("added_by_id");

-- CreateIndex
CREATE INDEX "expense_deleted_at_idx" ON "expense"("deleted_at");

-- AddForeignKey
ALTER TABLE "expense" ADD CONSTRAINT "expense_trip_run_id_fkey" FOREIGN KEY ("trip_run_id") REFERENCES "trip_run"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense" ADD CONSTRAINT "expense_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "expense_category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense" ADD CONSTRAINT "expense_added_by_id_fkey" FOREIGN KEY ("added_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- M6-02: rules Prisma does not model.
ALTER TABLE "expense" ADD CONSTRAINT "expense_amount_check" CHECK ("amount" > 0);
CREATE UNIQUE INDEX "expense_category_name_lower_key" ON "expense_category"(lower("name"));

-- M6-02: the ten default categories (database reference 6.5), so every database starts with them.
INSERT INTO "expense_category" ("id", "name", "updated_at") VALUES
    (gen_random_uuid(), 'Accommodation', CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'Fuel', CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'Meals', CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'Toll', CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'Parking', CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'Entry tickets', CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'Activities', CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'Vehicle rent', CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'Tips', CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'Miscellaneous', CURRENT_TIMESTAMP);
