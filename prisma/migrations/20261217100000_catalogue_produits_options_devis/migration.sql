-- Catalogue produits + options de devis (R0, 2026-12-17).
-- STRICTEMENT ADDITIF : une table neuve et vide, trois colonnes nullables sans defaut sur "devis".
-- AUCUNE enumeration (ni CREATE TYPE ni ALTER TYPE), AUCUN UPDATE / DELETE / rattrapage, AUCUNE donnee.
-- Les CHECK portent sur des colonnes neuves (NULL partout) : aucune ligne existante ne peut les violer.
-- Compatible avec l ANCIEN code (app comme worker) : migration AVANT le code. Aucun code worker ne lit ces objets.
--
-- Retour arriere (JAMAIS execute sans Will ; table vide et colonnes NULL tant que rien ne les ecrit), ordre inverse :
--   (apres le retour arriere SQL : prisma migrate resolve --rolled-back 20261217100000_catalogue_produits_options_devis)
--   ALTER TABLE "devis" DROP CONSTRAINT IF EXISTS "devis_options_sans_offre_chk", DROP CONSTRAINT IF EXISTS "devis_acompte_delai_jours_chk", DROP CONSTRAINT IF EXISTS "devis_acompte_pct_chk", DROP CONSTRAINT IF EXISTS "devis_options_tableau_chk";
--   ALTER TABLE "devis" DROP COLUMN IF EXISTS "acompte_delai_jours", DROP COLUMN IF EXISTS "acompte_pct", DROP COLUMN IF EXISTS "options";
--   DROP TRIGGER IF EXISTS "catalogue_produits_no_truncate" ON "catalogue_produits";
--   DROP TRIGGER IF EXISTS "catalogue_produits_no_delete" ON "catalogue_produits";
--   DROP TABLE IF EXISTS "catalogue_produits";
--   DROP FUNCTION IF EXISTS "catalogue_produits_refuse_delete"();

-- ---------------------------------------------------------------------------
-- catalogue_produits : table NEUVE et VIDE. Archivage seulement (trigger refusant DELETE et TRUNCATE).
-- ---------------------------------------------------------------------------
CREATE TABLE "catalogue_produits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(40) NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "nom" VARCHAR(200) NOT NULL,
    "nature" VARCHAR(30) NOT NULL,
    "tier_id" VARCHAR(80),
    "prix_public_ht_cents" INTEGER,
    "tarif_type" VARCHAR(12) NOT NULL,
    "offre_site_id" UUID,
    "fiche" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "a_valider" BOOLEAN NOT NULL DEFAULT true,
    "actif" BOOLEAN NOT NULL DEFAULT false,
    "archive_at" TIMESTAMPTZ,
    "maj_par_admin_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catalogue_produits_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "catalogue_produits_prix_chk" CHECK ("prix_public_ht_cents" IS NULL OR "prix_public_ht_cents" >= 0),
    CONSTRAINT "catalogue_produits_tarif_type_chk" CHECK ("tarif_type" IN ('fixe', 'a_partir_de', 'sur_devis', 'mensuel')),
    CONSTRAINT "catalogue_produits_tier_ou_prix_chk" CHECK ("tier_id" IS NULL OR "prix_public_ht_cents" IS NULL)
);

CREATE UNIQUE INDEX "catalogue_produits_code_key" ON "catalogue_produits"("code");
CREATE UNIQUE INDEX "catalogue_produits_slug_key" ON "catalogue_produits"("slug");
CREATE INDEX "catalogue_produits_nature_idx" ON "catalogue_produits"("nature");
CREATE INDEX "catalogue_produits_actif_idx" ON "catalogue_produits"("actif");

-- Une offre du site ne disparait jamais sous un produit qui la reference.
ALTER TABLE "catalogue_produits"
  ADD CONSTRAINT "catalogue_produits_offre_site_id_fkey" FOREIGN KEY ("offre_site_id") REFERENCES "offres_site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "catalogue_produits_refuse_delete"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'catalogue_produits : suppression interdite, archiver (archive_at) a la place';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "catalogue_produits_no_delete"
  BEFORE DELETE ON "catalogue_produits"
  FOR EACH ROW EXECUTE FUNCTION "catalogue_produits_refuse_delete"();

-- TRUNCATE aussi (meme fonction : elle refuse sans condition).
CREATE TRIGGER "catalogue_produits_no_truncate" BEFORE TRUNCATE ON "catalogue_produits"
  FOR EACH STATEMENT EXECUTE FUNCTION "catalogue_produits_refuse_delete"();

-- ---------------------------------------------------------------------------
-- devis : options, acompte (nullables, sans defaut)
-- ---------------------------------------------------------------------------
ALTER TABLE "devis"
  ADD COLUMN "options" JSONB,
  ADD COLUMN "acompte_pct" INTEGER,
  ADD COLUMN "acompte_delai_jours" INTEGER;

ALTER TABLE "devis"
  ADD CONSTRAINT "devis_options_tableau_chk" CHECK ("options" IS NULL OR jsonb_typeof("options") = 'array'),
  ADD CONSTRAINT "devis_acompte_pct_chk" CHECK ("acompte_pct" IS NULL OR "acompte_pct" BETWEEN 0 AND 100),
  ADD CONSTRAINT "devis_acompte_delai_jours_chk" CHECK ("acompte_delai_jours" IS NULL OR "acompte_delai_jours" >= 0),
  ADD CONSTRAINT "devis_options_sans_offre_chk" CHECK ("options" IS NULL OR "offre" IS NULL);
