-- Rollback de 20261226190000_apporteur_liste_carnet.
-- Seulement sur décision du fondateur, après sauvegarde, APRÈS avoir retiré les modèles de
-- `schema.prisma` (et le code qui les lit) et redéployé.
-- Rien n'est détruit : tables, contraintes et index sont mis de côté par un renommage (`_r1226d`), avec
-- leurs données. Les lignes mises de côté restent des données personnelles : une demande d'accès ou
-- d'effacement se traite alors aussi à la main sur ces tables.
-- La migration reste inscrite comme appliquée : pour la remettre, rejouer migration.sql à la main (les
-- tables neuves sont vides). Ne se joue qu'UNE fois.
BEGIN;
ALTER TABLE "apporteur_liste" RENAME CONSTRAINT "apporteur_liste_pkey" TO "apporteur_liste_pkey_r1226d";
ALTER TABLE "apporteur_liste" RENAME CONSTRAINT "apporteur_liste_denomination_check" TO "apporteur_liste_denomination_check_r1226d";
ALTER TABLE "apporteur_liste" RENAME CONSTRAINT "apporteur_liste_siren_check" TO "apporteur_liste_siren_check_r1226d";
ALTER TABLE "apporteur_liste" RENAME CONSTRAINT "apporteur_liste_siret_check" TO "apporteur_liste_siret_check_r1226d";
ALTER TABLE "apporteur_liste" RENAME CONSTRAINT "apporteur_liste_note_videe_check" TO "apporteur_liste_note_videe_check_r1226d";
ALTER INDEX "apporteur_liste_apporteur_id_idx" RENAME TO "apporteur_liste_apporteur_id_idx_r1226d";
ALTER INDEX "apporteur_liste_siren_actif_uniq" RENAME TO "apporteur_liste_siren_actif_uniq_r1226d";
ALTER TABLE "apporteur_liste" RENAME TO "apporteur_liste_r1226d";
ALTER TABLE "apporteur_liste_interlocuteurs" RENAME CONSTRAINT "apporteur_liste_interlocuteurs_pkey" TO "apporteur_liste_interlocuteurs_pkey_r1226d";
ALTER TABLE "apporteur_liste_interlocuteurs" RENAME CONSTRAINT "apporteur_liste_interlocuteurs_nom_check" TO "apporteur_liste_interlocuteurs_nom_check_r1226d";
ALTER TABLE "apporteur_liste_interlocuteurs" RENAME CONSTRAINT "apporteur_liste_interlocuteurs_efface_check" TO "apporteur_liste_interlocuteurs_efface_check_r1226d";
ALTER INDEX "apporteur_liste_interlocuteurs_apporteur_id_idx" RENAME TO "apporteur_liste_interlocuteurs_apporteur_id_idx_r1226d";
ALTER INDEX "apporteur_liste_interlocuteurs_liste_id_idx" RENAME TO "apporteur_liste_interlocuteurs_liste_id_idx_r1226d";
ALTER INDEX "apporteur_liste_interlocuteurs_email_hash_idx" RENAME TO "apporteur_liste_interlocuteurs_email_hash_idx_r1226d";
ALTER INDEX "apporteur_liste_interlocuteurs_phone_hash_idx" RENAME TO "apporteur_liste_interlocuteurs_phone_hash_idx_r1226d";
ALTER TABLE "apporteur_liste_interlocuteurs" RENAME TO "apporteur_liste_interlocuteurs_r1226d";
ALTER TABLE "apporteur_transmissions" RENAME CONSTRAINT "apporteur_transmissions_pkey" TO "apporteur_transmissions_pkey_r1226d";
ALTER TABLE "apporteur_transmissions" RENAME CONSTRAINT "apporteur_transmissions_attestation_check" TO "apporteur_transmissions_attestation_check_r1226d";
ALTER TABLE "apporteur_transmissions" RENAME CONSTRAINT "apporteur_transmissions_etat_check" TO "apporteur_transmissions_etat_check_r1226d";
ALTER TABLE "apporteur_transmissions" RENAME CONSTRAINT "apporteur_transmissions_essais_check" TO "apporteur_transmissions_essais_check_r1226d";
ALTER INDEX "apporteur_transmissions_event_id_key" RENAME TO "apporteur_transmissions_event_id_key_r1226d";
ALTER INDEX "apporteur_transmissions_apporteur_id_empreinte_idx" RENAME TO "apporteur_transmissions_apporteur_id_empreinte_idx_r1226d";
ALTER INDEX "apporteur_transmissions_etat_cree_le_idx" RENAME TO "apporteur_transmissions_etat_cree_le_idx_r1226d";
ALTER INDEX "apporteur_transmissions_interlocuteur_id_idx" RENAME TO "apporteur_transmissions_interlocuteur_id_idx_r1226d";
ALTER TABLE "apporteur_transmissions" RENAME TO "apporteur_transmissions_r1226d";
COMMIT;
