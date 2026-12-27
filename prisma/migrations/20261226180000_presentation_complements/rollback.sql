-- Rollback de 20261226180000_presentation_complements.
-- Seulement sur décision du fondateur, après sauvegarde, APRÈS avoir retiré le modèle de `schema.prisma`
-- (et le code qui le lit) et redéployé.
-- Rien n'est détruit : table, contraintes et index sont mis de côté par un renommage (`_r1226c`), avec leurs
-- données. Les lignes mises de côté restent des données personnelles : une demande d'accès ou d'effacement
-- se traite alors aussi à la main sur cette table.
-- La migration reste inscrite comme appliquée : pour la remettre, rejouer migration.sql à la main (la table
-- neuve est vide). Ne se joue qu'UNE fois.
BEGIN;
ALTER TABLE "presentation_complements" RENAME CONSTRAINT "presentation_complements_pkey" TO "presentation_complements_pkey_r1226c";
ALTER TABLE "presentation_complements" RENAME CONSTRAINT "presentation_complements_type_check" TO "presentation_complements_type_check_r1226c";
ALTER TABLE "presentation_complements" RENAME CONSTRAINT "presentation_complements_statut_check" TO "presentation_complements_statut_check_r1226c";
ALTER TABLE "presentation_complements" RENAME CONSTRAINT "presentation_complements_decision_check" TO "presentation_complements_decision_check_r1226c";
ALTER TABLE "presentation_complements" RENAME CONSTRAINT "presentation_complements_essais_check" TO "presentation_complements_essais_check_r1226c";
ALTER TABLE "presentation_complements" RENAME CONSTRAINT "presentation_complements_emission_check" TO "presentation_complements_emission_check_r1226c";
ALTER INDEX "presentation_complements_presentation_id_idx" RENAME TO "presentation_complements_presentation_id_idx_r1226c";
ALTER INDEX "presentation_complements_statut_propose_le_idx" RENAME TO "presentation_complements_statut_propose_le_idx_r1226c";
ALTER INDEX "presentation_complements_une_ouverte_uniq" RENAME TO "presentation_complements_une_ouverte_uniq_r1226c";
ALTER TABLE "presentation_complements" RENAME TO "presentation_complements_r1226c";
COMMIT;
