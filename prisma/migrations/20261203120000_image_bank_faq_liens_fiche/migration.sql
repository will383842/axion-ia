-- G9-14a (PR-2a) : colonnes `faq` et `liens` des fiches de la galerie.
--
-- Migration ADDITIVE : deux colonnes JSONB, NULL, sans valeur par défaut (pas de
-- réécriture de la table). Aucun UPDATE, aucun DELETE, aucun DROP. Rejouable
-- (IF NOT EXISTS).
--
-- Colonnes d'abord, lecture ensuite (AGENTS.md, DEUX conteneurs) : le worker
-- écrit dans cette table sans `select` ; schema.prisma ne les déclarera qu'après
-- la preuve qu'elles existent en production (PR-2b).
--
-- Retour arrière : ne rien faire, l'ancien code ignore ces colonnes. Ne jamais
-- les supprimer.

ALTER TABLE "image_asset_translations" ADD COLUMN IF NOT EXISTS "faq" JSONB;
ALTER TABLE "image_asset_translations" ADD COLUMN IF NOT EXISTS "liens" JSONB;
