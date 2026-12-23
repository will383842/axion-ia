-- Infographies sur pages (plan-infographies-sur-pages, lot S-1). ADDITIVE : deux tables neuves,
-- leurs index et une clé étrangère vers image_assets. Aucune colonne existante modifiée, aucune
-- donnée touchée, aucun DROP / RENAME / UPDATE / DELETE, aucune énumération. Rejouable.
-- Table laissée vide tant que EPINGLES_SUR_PAGES_ENABLED n'est pas allumé (S-2) : retour arrière
-- = ne rien faire (jamais de DROP).

-- CreateTable
CREATE TABLE IF NOT EXISTS "epingles_sur_page" (
    "id" TEXT NOT NULL,
    "visuel_id" VARCHAR(64) NOT NULL,
    "index" INTEGER NOT NULL DEFAULT 0,
    "type" VARCHAR(20) NOT NULL DEFAULT 'epingle',
    "chemin" VARCHAR(300) NOT NULL,
    "lien_zernio" VARCHAR(1000),
    "image_asset_id" UUID NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "texte_alt" VARCHAR(500) NOT NULL,
    "legende" VARCHAR(160) NOT NULL,
    "texte_infographie" TEXT,
    "personne" VARCHAR(20) NOT NULL DEFAULT 'aucune',
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "recue_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "maj_le" TIMESTAMPTZ(3) NOT NULL,
    "retiree_le" TIMESTAMPTZ(3),

    CONSTRAINT "epingles_sur_page_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "epingle_receptions" (
    "nonce" VARCHAR(128) NOT NULL,
    "recue_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "epingle_receptions_pkey" PRIMARY KEY ("nonce")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "epingles_sur_page_chemin_retiree_le_idx" ON "epingles_sur_page"("chemin", "retiree_le");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "epingles_sur_page_image_asset_id_idx" ON "epingles_sur_page"("image_asset_id");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "epingles_sur_page_visuel_id_index_key" ON "epingles_sur_page"("visuel_id", "index");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "epingle_receptions_recue_le_idx" ON "epingle_receptions"("recue_le");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'epingles_sur_page_image_asset_id_fkey'
  ) THEN
    ALTER TABLE "epingles_sur_page" ADD CONSTRAINT "epingles_sur_page_image_asset_id_fkey" FOREIGN KEY ("image_asset_id") REFERENCES "image_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
