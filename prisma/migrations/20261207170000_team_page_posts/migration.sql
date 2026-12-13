-- M3 : état des posts d'une page collaborateur. Additive : une table, trois index.
CREATE TABLE IF NOT EXISTS "team_page_posts" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL REFERENCES "team_members"("id") ON DELETE CASCADE,
    "reseau" VARCHAR(20) NOT NULL,
    "cle_studio" VARCHAR(80) NOT NULL,
    "etat" VARCHAR(20) NOT NULL,
    "prevu_le" TIMESTAMPTZ(3),
    "publie_le" TIMESTAMPTZ(3),
    "lien_public" VARCHAR(500),
    "retire_a_main_le" TIMESTAMPTZ(3),
    "retire_a_main_par" VARCHAR(64),
    "maj_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "team_page_posts_pkey" PRIMARY KEY ("id"),
    CHECK ("reseau" IN ('linkedin','instagram','facebook')),
    CHECK ("etat" IN ('a_valider','programme','publie','retire_studio','archive','echec'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "team_page_posts_cle_studio_key" ON "team_page_posts"("cle_studio");
CREATE INDEX IF NOT EXISTS "team_page_posts_member_id_idx" ON "team_page_posts"("member_id");
CREATE INDEX IF NOT EXISTS "team_page_posts_etat_idx" ON "team_page_posts"("etat");
