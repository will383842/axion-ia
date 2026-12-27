-- Rollback de 20261227150000_espace_client_acces.
-- Seulement sur décision du fondateur, après sauvegarde, APRÈS avoir retiré les modèles de
-- `schema.prisma` et le code qui les lit ou les écrit (fusion et « Défaire » compris), et redéployé.
-- ⛔ Tant qu'un membre vivant existe, ne pas revenir en arrière : sans le retrait fait par la fusion,
-- un membre suivrait sa personne dans l'autre entreprise.
-- Rien n'est détruit : tables, contraintes et index sont mis de côté par un renommage (`_r1227`), avec
-- leurs données et leurs clés étrangères. Une demande d'accès ou d'effacement, ou la suppression d'une
-- fiche ou d'une personne qui y figure, se traite alors aussi à la main sur ces tables.
-- La migration reste inscrite comme appliquée : pour la remettre, rejouer migration.sql à la main (les
-- tables neuves sont vides). Ne se joue qu'UNE fois.
BEGIN;
ALTER TABLE "espace_client_membres" RENAME CONSTRAINT "espace_client_membres_pkey" TO "espace_client_membres_pkey_r1227";
ALTER TABLE "espace_client_membres" RENAME CONSTRAINT "espace_client_membres_email_hash_check" TO "espace_client_membres_email_hash_check_r1227";
ALTER TABLE "espace_client_membres" RENAME CONSTRAINT "espace_client_membres_role_check" TO "espace_client_membres_role_check_r1227";
ALTER TABLE "espace_client_membres" RENAME CONSTRAINT "espace_client_membres_retire_motif_check" TO "espace_client_membres_retire_motif_check_r1227";
ALTER TABLE "espace_client_membres" RENAME CONSTRAINT "espace_client_membres_retrait_motive_check" TO "espace_client_membres_retrait_motive_check_r1227";
ALTER TABLE "espace_client_membres" RENAME CONSTRAINT "espace_client_membres_client_id_fkey" TO "espace_client_membres_client_id_fkey_r1227";
ALTER TABLE "espace_client_membres" RENAME CONSTRAINT "espace_client_membres_contact_meme_client" TO "espace_client_membres_contact_meme_client_r1227";
ALTER INDEX "espace_client_membres_client_id_idx" RENAME TO "espace_client_membres_client_id_idx_r1227";
ALTER INDEX "espace_client_membres_contact_id_client_id_idx" RENAME TO "espace_client_membres_contact_id_client_id_idx_r1227";
ALTER INDEX "espace_client_membres_email_hash_idx" RENAME TO "espace_client_membres_email_hash_idx_r1227";
ALTER INDEX "espace_client_membres_un_vivant_par_contact" RENAME TO "espace_client_membres_un_vivant_par_contact_r1227";
ALTER INDEX "espace_client_membres_un_vivant_par_email" RENAME TO "espace_client_membres_un_vivant_par_email_r1227";
ALTER TABLE "espace_client_membres" RENAME TO "espace_client_membres_r1227";
ALTER TABLE "espace_client_liens" RENAME CONSTRAINT "espace_client_liens_pkey" TO "espace_client_liens_pkey_r1227";
ALTER TABLE "espace_client_liens" RENAME CONSTRAINT "espace_client_liens_token_hash_check" TO "espace_client_liens_token_hash_check_r1227";
ALTER TABLE "espace_client_liens" RENAME CONSTRAINT "espace_client_liens_nature_check" TO "espace_client_liens_nature_check_r1227";
ALTER TABLE "espace_client_liens" RENAME CONSTRAINT "espace_client_liens_membre_id_fkey" TO "espace_client_liens_membre_id_fkey_r1227";
ALTER INDEX "espace_client_liens_token_hash_key" RENAME TO "espace_client_liens_token_hash_key_r1227";
ALTER INDEX "espace_client_liens_membre_id_cree_le_idx" RENAME TO "espace_client_liens_membre_id_cree_le_idx_r1227";
ALTER TABLE "espace_client_liens" RENAME TO "espace_client_liens_r1227";
ALTER TABLE "espace_client_sessions" RENAME CONSTRAINT "espace_client_sessions_pkey" TO "espace_client_sessions_pkey_r1227";
ALTER TABLE "espace_client_sessions" RENAME CONSTRAINT "espace_client_sessions_token_hash_check" TO "espace_client_sessions_token_hash_check_r1227";
ALTER TABLE "espace_client_sessions" RENAME CONSTRAINT "espace_client_sessions_membre_id_fkey" TO "espace_client_sessions_membre_id_fkey_r1227";
ALTER INDEX "espace_client_sessions_token_hash_key" RENAME TO "espace_client_sessions_token_hash_key_r1227";
ALTER INDEX "espace_client_sessions_membre_id_idx" RENAME TO "espace_client_sessions_membre_id_idx_r1227";
ALTER TABLE "espace_client_sessions" RENAME TO "espace_client_sessions_r1227";
COMMIT;
