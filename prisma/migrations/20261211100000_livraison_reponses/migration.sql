-- Lot L4a (échanges console) : état de livraison des réponses écrites à la main.
-- Ajout seul : quatre colonnes NULLABLES, sans défaut, sans contrainte, sans énumération Postgres.
-- Aucun DROP, aucun renommage, aucune donnée écrite. Aucun code ne lit ni n'écrit ces colonnes
-- à ce stade : l'ancien comme le nouveau conteneur (app ou worker) tournent sans les connaître.
ALTER TABLE "submission_replies"
  ADD COLUMN IF NOT EXISTS "livraison_evenement" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "livraison_le" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "livraison_motif" TEXT,
  ADD COLUMN IF NOT EXISTS "alerte_livraison_le" TIMESTAMPTZ(3);
