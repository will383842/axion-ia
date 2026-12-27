-- Rollback de 20261227193000_espace_client_journal.
-- Seulement sur décision du fondateur, après sauvegarde. ORDRE : le code d'abord, la base ensuite. Avec le
-- code du lot L6 encore en ligne, inviter, entrer et changer un rôle échoueraient.
-- Rien n'est détruit : la table, ses contraintes, ses index et sa fonction sont mis de côté par un renommage
-- (`_r1228`), avec leurs lignes. Les déclencheurs suivent la table : elle reste en ajout seul.
-- Le CHECK élargi de `espace_client_membres.retire_motif` RESTE en place, exprès : des lignes peuvent déjà
-- porter `entreprise_changee`, et l'ancienne liste les refuserait, tout de suite ou à leur prochaine
-- écriture (une fusion déplace ces lignes). La liste élargie contient l'ancienne : l'ancien code n'est pas gêné.
-- La migration reste inscrite comme appliquée : pour la remettre, rejouer migration.sql à la main (la table
-- neuve est vide). Ne se joue qu'UNE fois.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE "espace_client_journal" RENAME CONSTRAINT "espace_client_journal_pkey" TO "espace_client_journal_pkey_r1228";
ALTER TABLE "espace_client_journal" RENAME CONSTRAINT "espace_client_journal_action_check" TO "espace_client_journal_action_check_r1228";
ALTER TABLE "espace_client_journal" RENAME CONSTRAINT "espace_client_journal_membre_check" TO "espace_client_journal_membre_check_r1228";
ALTER TABLE "espace_client_journal" RENAME CONSTRAINT "espace_client_journal_motif_check" TO "espace_client_journal_motif_check_r1228";
ALTER TABLE "espace_client_journal" RENAME CONSTRAINT "espace_client_journal_motif_present_check" TO "espace_client_journal_motif_present_check_r1228";
ALTER TABLE "espace_client_journal" RENAME CONSTRAINT "espace_client_journal_role_check" TO "espace_client_journal_role_check_r1228";
ALTER TABLE "espace_client_journal" RENAME CONSTRAINT "espace_client_journal_role_present_check" TO "espace_client_journal_role_present_check_r1228";
ALTER TABLE "espace_client_journal" RENAME CONSTRAINT "espace_client_journal_acteur_type_check" TO "espace_client_journal_acteur_type_check_r1228";
ALTER TABLE "espace_client_journal" RENAME CONSTRAINT "espace_client_journal_acteur_id_check" TO "espace_client_journal_acteur_id_check_r1228";
ALTER TABLE "espace_client_journal" RENAME CONSTRAINT "espace_client_journal_piece_check" TO "espace_client_journal_piece_check_r1228";
ALTER INDEX "espace_client_journal_client_id_cree_le_idx" RENAME TO "espace_client_journal_client_id_cree_le_idx_r1228";
ALTER INDEX "espace_client_journal_membre_id_cree_le_idx" RENAME TO "espace_client_journal_membre_id_cree_le_idx_r1228";
ALTER INDEX "espace_client_journal_cree_le_idx" RENAME TO "espace_client_journal_cree_le_idx_r1228";
ALTER INDEX "espace_client_liens_nature_cree_le_idx" RENAME TO "espace_client_liens_nature_cree_le_idx_r1228";
ALTER FUNCTION "espace_client_journal_garde"() RENAME TO "espace_client_journal_garde_r1228";
ALTER TABLE "espace_client_journal" RENAME TO "espace_client_journal_r1228";
COMMIT;
