-- CreateTable
CREATE TABLE "staff_invite" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "role" "user_role" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "invited_by_id" UUID,
    "accepted_at" TIMESTAMPTZ(3),
    "accepted_user_id" UUID,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "staff_invite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_invite_token_hash_key" ON "staff_invite"("token_hash");

-- CreateIndex
CREATE INDEX "staff_invite_email_idx" ON "staff_invite"("email");

-- CreateIndex
CREATE INDEX "staff_invite_invited_by_id_idx" ON "staff_invite"("invited_by_id");

-- CreateIndex
CREATE INDEX "staff_invite_accepted_user_id_idx" ON "staff_invite"("accepted_user_id");

-- CreateIndex
CREATE INDEX "staff_invite_created_at_idx" ON "staff_invite"("created_at");

-- AddForeignKey
ALTER TABLE "staff_invite" ADD CONSTRAINT "staff_invite_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_invite" ADD CONSTRAINT "staff_invite_accepted_user_id_fkey" FOREIGN KEY ("accepted_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
