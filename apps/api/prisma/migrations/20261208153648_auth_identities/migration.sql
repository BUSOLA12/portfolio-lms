-- Identity links — step 1.15, D25 ("Continue with Google").
--
-- One row says "this provider's account belongs to this user". Keyed on the
-- provider's permanent ID (Google's `sub`), never the email, which a person
-- can change on their Google account.
--
-- The two unique indexes are the rules, enforced here rather than in code so
-- that two sign-ins a millisecond apart cannot both link:
--   (provider, subject)  one Google account belongs to at most one user
--   (user_id, provider)  one user links at most one Google account
-- The second leads with user_id, so it also serves the cascade; no separate
-- user_id index is needed, unlike auth_sessions and one_time_tokens.

-- CreateEnum
CREATE TYPE "auth_provider" AS ENUM ('google');

-- CreateTable
CREATE TABLE "auth_identities" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v7(),
    "user_id" UUID NOT NULL,
    "provider" "auth_provider" NOT NULL,
    "subject" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_identities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "auth_identities_provider_subject_key" ON "auth_identities"("provider", "subject");

-- CreateIndex
CREATE UNIQUE INDEX "auth_identities_user_id_provider_key" ON "auth_identities"("user_id", "provider");

-- AddForeignKey
ALTER TABLE "auth_identities" ADD CONSTRAINT "auth_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
