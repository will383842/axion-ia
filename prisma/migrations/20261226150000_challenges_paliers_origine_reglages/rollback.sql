-- Rollback de 20261226150000_challenges_paliers_origine_reglages.
-- Seulement sur décision du fondateur, après sauvegarde, APRÈS avoir retiré ces champs de `schema.prisma`
-- (et le code qui les lit) et redéployé. Rien n'est détruit : tables, colonnes, contraintes et index sont
-- mis de côté par un renommage, avec leurs données. La migration reste inscrite comme appliquée : pour la
-- remettre, rejouer migration.sql à la main (les noms d'origine sont libres). Les colonnes et tables
-- renommées `_r1226` restent à côté. Ne se joue qu'UNE fois. L'ancienne règle « une prime par période » est
-- remise en premier : la nouvelle lit `niveau`, sans elle toute création de prime échouerait.
BEGIN;
CREATE OR REPLACE FUNCTION "challenges_primes_une_par_periode"() RETURNS trigger AS $$
BEGIN
  IF NEW."statut" <> 'refusee' AND EXISTS (
    SELECT 1
    FROM "challenges_primes" p
    JOIN "challenges_apporteur" autre ON autre."id" = p."challenge_id"
    JOIN "challenges_apporteur" ce ON ce."id" = NEW."challenge_id"
    WHERE p."apporteur_id" = NEW."apporteur_id"
      AND p."statut" <> 'refusee'
      AND ce."debut_le" <= autre."fin_le" AND autre."debut_le" <= ce."fin_le"
  ) THEN
    RAISE EXCEPTION 'challenges_primes : une seule prime par apporteur et par période';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
ALTER TABLE "challenges_apporteur" RENAME COLUMN "publication_programmee_le" TO "publication_programmee_le_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "programmee_par" TO "programmee_par_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "programmee_at" TO "programmee_at_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "programmee_empreinte" TO "programmee_empreinte_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "programmee_deja_commence" TO "programmee_deja_commence_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "suspendu_le" TO "suspendu_le_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "suspendu_par" TO "suspendu_par_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "suspension_motif" TO "suspension_motif_r1226";
ALTER TABLE "challenges_primes" RENAME COLUMN "creee_par" TO "creee_par_r1226";
ALTER INDEX "challenges_primes_apporteur_id_idx" RENAME TO "challenges_primes_apporteur_id_idx_r1226";
ALTER TABLE "challenges_apporteur" RENAME CONSTRAINT "challenges_apporteur_niveau_check" TO "challenges_apporteur_niveau_check_r1226";
ALTER TABLE "challenges_apporteur" RENAME CONSTRAINT "challenges_apporteur_type_ligne_check" TO "challenges_apporteur_type_ligne_check_r1226";
ALTER TABLE "challenges_apporteur" RENAME CONSTRAINT "challenges_apporteur_prix_minimum_check" TO "challenges_apporteur_prix_minimum_check_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "niveau" TO "niveau_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "version" TO "version_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "produits_eligibles" TO "produits_eligibles_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "prix_net_minimum_cents" TO "prix_net_minimum_cents_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "duree_individuelle_jours" TO "duree_individuelle_jours_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "depart_au_plus_tot_le" TO "depart_au_plus_tot_le_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "carence_jours" TO "carence_jours_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "plafond_beneficiaires" TO "plafond_beneficiaires_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "fenetre_mois" TO "fenetre_mois_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "entrants_depuis" TO "entrants_depuis_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "entrants_jusqu_au" TO "entrants_jusqu_au_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "type_ligne" TO "type_ligne_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "afficher_marches_neutres" TO "afficher_marches_neutres_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "cumul_mention" TO "cumul_mention_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "periode_libelle" TO "periode_libelle_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "theme" TO "theme_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "saison" TO "saison_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "couleur_famille" TO "couleur_famille_r1226";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "accroche_email" TO "accroche_email_r1226";
ALTER TABLE "challenges_primes" RENAME CONSTRAINT "challenges_primes_palier_rang_check" TO "challenges_primes_palier_rang_check_r1226";
ALTER TABLE "challenges_primes" RENAME CONSTRAINT "challenges_primes_montant_check" TO "challenges_primes_montant_check_r1226";
ALTER TABLE "challenges_primes" RENAME COLUMN "palier_rang" TO "palier_rang_r1226";
ALTER TABLE "challenges_primes" RENAME COLUMN "montant_ht_cents" TO "montant_ht_cents_r1226";
ALTER TABLE "challenges_primes" RENAME COLUMN "version_reglement" TO "version_reglement_r1226";
ALTER TABLE "challenges_primes" RENAME COLUMN "empreinte_reglement" TO "empreinte_reglement_r1226";
ALTER TABLE "challenges_primes" RENAME COLUMN "payable_le" TO "payable_le_r1226";
ALTER TABLE "challenges_primes" RENAME COLUMN "fenetre_debut_le" TO "fenetre_debut_le_r1226";
ALTER TABLE "challenges_primes" RENAME COLUMN "fenetre_fin_le" TO "fenetre_fin_le_r1226";
ALTER TABLE "challenges_primes" RENAME COLUMN "fenetre_paiement_jusqu_au" TO "fenetre_paiement_jusqu_au_r1226";
ALTER TABLE "challenges_paliers" RENAME CONSTRAINT "challenges_paliers_pkey" TO "challenges_paliers_pkey_r1226";
ALTER TABLE "challenges_paliers" RENAME CONSTRAINT "challenges_paliers_rang_check" TO "challenges_paliers_rang_check_r1226";
ALTER TABLE "challenges_paliers" RENAME CONSTRAINT "challenges_paliers_seuil_check" TO "challenges_paliers_seuil_check_r1226";
ALTER TABLE "challenges_paliers" RENAME CONSTRAINT "challenges_paliers_montant_check" TO "challenges_paliers_montant_check_r1226";
ALTER TABLE "challenges_paliers" RENAME CONSTRAINT "challenges_paliers_type_check" TO "challenges_paliers_type_check_r1226";
ALTER INDEX "challenges_paliers_version_rang_key" RENAME TO "challenges_paliers_version_rang_key_r1226";
ALTER INDEX "challenges_paliers_version_seuil_key" RENAME TO "challenges_paliers_version_seuil_key_r1226";
ALTER TABLE "challenges_paliers" RENAME TO "challenges_paliers_r1226";
ALTER TABLE "challenges_primes_versements" RENAME CONSTRAINT "challenges_primes_versements_pkey" TO "challenges_primes_versements_pkey_r1226";
ALTER TABLE "challenges_primes_versements" RENAME CONSTRAINT "challenges_primes_versements_rang_check" TO "challenges_primes_versements_rang_check_r1226";
ALTER TABLE "challenges_primes_versements" RENAME CONSTRAINT "challenges_primes_versements_montant_check" TO "challenges_primes_versements_montant_check_r1226";
ALTER TABLE "challenges_primes_versements" RENAME CONSTRAINT "challenges_primes_versements_statut_check" TO "challenges_primes_versements_statut_check_r1226";
ALTER INDEX "challenges_primes_versements_prime_id_palier_rang_key" RENAME TO "challenges_primes_versements_prime_id_palier_rang_key_r1226";
ALTER INDEX "challenges_primes_versements_statut_idx" RENAME TO "challenges_primes_versements_statut_idx_r1226";
ALTER TABLE "challenges_primes_versements" RENAME TO "challenges_primes_versements_r1226";
ALTER TABLE "ventes_origine" RENAME CONSTRAINT "ventes_origine_pkey" TO "ventes_origine_pkey_r1226";
ALTER TABLE "ventes_origine" RENAME CONSTRAINT "ventes_origine_origine_check" TO "ventes_origine_origine_check_r1226";
ALTER INDEX "ventes_origine_facture_id_key" RENAME TO "ventes_origine_facture_id_key_r1226";
ALTER TABLE "ventes_origine" RENAME TO "ventes_origine_r1226";
ALTER TABLE "challenges_reglages" RENAME CONSTRAINT "challenges_reglages_pkey" TO "challenges_reglages_pkey_r1226";
ALTER TABLE "challenges_reglages" RENAME TO "challenges_reglages_r1226";
ALTER TABLE "challenges_historique" RENAME CONSTRAINT "challenges_historique_pkey" TO "challenges_historique_pkey_r1226";
ALTER INDEX "challenges_historique_objet_idx" RENAME TO "challenges_historique_objet_idx_r1226";
ALTER TABLE "challenges_historique" RENAME TO "challenges_historique_r1226";
COMMIT;
