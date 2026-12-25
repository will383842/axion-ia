-- Codes de secours des comptes d'administration. Additive : une table, un index unique, une clé étrangère.
-- Aucune ligne existante n'est lue ni modifiée ; aucun code applicatif n'utilise cette table dans ce lot.
CREATE TABLE IF NOT EXISTS "admin_codes_secours" (
    "id" UUID NOT NULL,
    "admin_user_id" UUID NOT NULL,
    "code_hash" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "used_at" TIMESTAMP(3),
    CONSTRAINT "admin_codes_secours_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "admin_codes_secours_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "admin_codes_secours_admin_user_id_code_hash_key" ON "admin_codes_secours"("admin_user_id", "code_hash");
