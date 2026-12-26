-- Rollback de 20261226160000_challenges_acceptations_presentation_lots.
-- Seulement sur décision du fondateur, après sauvegarde, APRÈS avoir retiré ces champs de `schema.prisma`
-- (et le code qui les lit) et redéployé. À jouer AVANT celui de M-CH1 si les deux reviennent en arrière.
-- Rien n'est détruit : tables, colonnes, contraintes et index sont mis de côté par un renommage (`_r1226b`), avec leurs
-- données ; leurs déclencheurs les suivent. L'ancien index unique et l'ancienne fonction de M-CH1 sont remis.
-- Seul objet retiré : l'index partiel « une prime ordinaire » (aucune donnée). Renommé, il interdirait une deuxième
-- prime de présentation après une repose.
-- REFUSÉ EN ENTIER, sans rien changer, s'il existe une prime de présentation, une correction, un lot ou une décision
-- à la main en cours, un challenge publié qui exige l'acceptation ou un versement daté plus tard : l'ancien code
-- paierait autre chose. Il faut alors corriger vers l'avant.
-- Après une remise (migration.sql rejouée), les tables et colonnes neuves sont VIDES : recopier à la main les lignes
-- `_r1226b` (acceptations, présentations, lots, enveloppes, `acceptation_requise`) avant de rallumer quoi que ce soit.
-- Les lignes mises de côté (`_r1226b`) restent des données personnelles : une demande d'accès ou d'effacement
-- se traite alors aussi à la main sur ces tables.
-- La migration reste inscrite comme appliquée : pour la remettre, rejouer migration.sql à la main. Ne se joue
-- qu'UNE fois.
BEGIN;
LOCK TABLE "challenges_apporteur", "challenges_primes", "challenges_primes_versements", "challenges_remises_lots",
  "challenges_decisions_journees" IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "challenges_primes" WHERE "presente_id" IS NOT NULL) THEN
    RAISE EXCEPTION 'retour arrière refusé : il existe des primes de présentation, corriger vers l''avant';
  END IF;
  IF EXISTS (SELECT 1 FROM "challenges_primes" WHERE "montant_corrige_ht_cents" IS NOT NULL AND "statut" IN ('a_valider', 'validee'))
    OR EXISTS (SELECT 1 FROM "challenges_remises_lots" WHERE "statut" <> 'refuse')
    OR EXISTS (SELECT 1 FROM "challenges_decisions_journees" WHERE "annulee_le" IS NULL)
    OR EXISTS (SELECT 1 FROM "challenges_apporteur" WHERE "acceptation_requise" AND "statut" = 'publie')
    OR EXISTS (SELECT 1 FROM "challenges_primes_versements" WHERE "payable_le" > CURRENT_DATE AND "statut" = 'a_valider') THEN
    RAISE EXCEPTION 'retour arrière refusé : corrections, lots, décisions, acceptations ou dates de versement en cours, corriger vers l''avant';
  END IF;
END;
$$;
CREATE UNIQUE INDEX "challenges_primes_challenge_id_apporteur_id_key" ON "challenges_primes"("challenge_id", "apporteur_id");
CREATE OR REPLACE FUNCTION "challenges_primes_une_par_periode"() RETURNS trigger AS $$
BEGIN
  IF NEW."statut" <> 'refusee' AND EXISTS (
    SELECT 1
    FROM "challenges_primes" p
    JOIN "challenges_apporteur" autre ON autre."id" = p."challenge_id"
    JOIN "challenges_apporteur" ce ON ce."id" = NEW."challenge_id"
    WHERE p."apporteur_id" = NEW."apporteur_id"
      AND p."statut" <> 'refusee'
      AND COALESCE(ce."niveau", 'mensuel') = COALESCE(autre."niveau", 'mensuel')
      AND ce."debut_le" <= autre."fin_le" AND autre."debut_le" <= ce."fin_le"
  ) THEN
    RAISE EXCEPTION 'challenges_primes : une seule prime par apporteur et par période';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP INDEX "challenges_primes_une_ordinaire_uniq";
-- Le contrôle du total versé reste posé mais ne vérifie plus rien (rien n'est supprimé).
CREATE OR REPLACE FUNCTION "challenges_primes_versements_total"() RETURNS trigger AS $$
BEGIN
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
ALTER TABLE "challenges_primes_versements" RENAME COLUMN "version_reglement" TO "version_reglement_r1226b";
ALTER TABLE "challenges_primes_versements" RENAME COLUMN "payable_le" TO "payable_le_r1226b";
ALTER INDEX "challenges_primes_une_par_presente_uniq" RENAME TO "challenges_primes_une_par_presente_uniq_r1226b";
ALTER INDEX "challenges_primes_presente_une_fois_uniq" RENAME TO "challenges_primes_presente_une_fois_uniq_r1226b";
ALTER INDEX "challenges_primes_challenge_id_idx" RENAME TO "challenges_primes_challenge_id_idx_r1226b";
ALTER TABLE "challenges_primes" RENAME CONSTRAINT "challenges_primes_correction_code_check" TO "challenges_primes_correction_code_check_r1226b";
ALTER TABLE "challenges_primes" RENAME CONSTRAINT "challenges_primes_correction_complete_check" TO "challenges_primes_correction_complete_check_r1226b";
ALTER TABLE "challenges_apporteur" RENAME COLUMN "acceptation_requise" TO "acceptation_requise_r1226b";
ALTER TABLE "challenges_primes" RENAME COLUMN "presente_id" TO "presente_id_r1226b";
ALTER TABLE "challenges_primes" RENAME COLUMN "montant_corrige_ht_cents" TO "montant_corrige_ht_cents_r1226b";
ALTER TABLE "challenges_primes" RENAME COLUMN "correction_code" TO "correction_code_r1226b";
ALTER TABLE "challenges_primes" RENAME COLUMN "correction_motif" TO "correction_motif_r1226b";
ALTER TABLE "challenges_primes" RENAME COLUMN "corrigee_par" TO "corrigee_par_r1226b";
ALTER TABLE "challenges_primes" RENAME COLUMN "corrigee_at" TO "corrigee_at_r1226b";
ALTER TABLE "challenges_acceptations" RENAME CONSTRAINT "challenges_acceptations_pkey" TO "challenges_acceptations_pkey_r1226b";
ALTER TABLE "challenges_acceptations" RENAME CONSTRAINT "challenges_acceptations_version_check" TO "challenges_acceptations_version_check_r1226b";
ALTER TABLE "challenges_acceptations" RENAME CONSTRAINT "challenges_acceptations_canal_check" TO "challenges_acceptations_canal_check_r1226b";
ALTER TABLE "challenges_acceptations" RENAME CONSTRAINT "challenges_acceptations_ip_videe_check" TO "challenges_acceptations_ip_videe_check_r1226b";
ALTER TABLE "challenges_acceptations" RENAME CONSTRAINT "challenges_acceptations_courriel_check" TO "challenges_acceptations_courriel_check_r1226b";
ALTER INDEX "challenges_acceptations_une_par_version_key" RENAME TO "challenges_acceptations_une_par_version_key_r1226b";
ALTER INDEX "challenges_acceptations_apporteur_id_idx" RENAME TO "challenges_acceptations_apporteur_id_idx_r1226b";
ALTER TABLE "challenges_acceptations" RENAME TO "challenges_acceptations_r1226b";
ALTER TABLE "presentations_contact" RENAME CONSTRAINT "presentations_contact_pkey" TO "presentations_contact_pkey_r1226b";
ALTER TABLE "presentations_contact" RENAME CONSTRAINT "presentations_contact_source_check" TO "presentations_contact_source_check_r1226b";
ALTER TABLE "presentations_contact" RENAME CONSTRAINT "presentations_contact_pas_soi_meme_check" TO "presentations_contact_pas_soi_meme_check_r1226b";
ALTER TABLE "presentations_contact" RENAME CONSTRAINT "presentations_contact_entiere_ou_coupee_check" TO "presentations_contact_entiere_ou_coupee_check_r1226b";
ALTER TABLE "presentations_contact" RENAME CONSTRAINT "presentations_contact_code_suit_presentateur_check" TO "presentations_contact_code_suit_presentateur_check_r1226b";
ALTER INDEX "presentations_contact_submission_id_key" RENAME TO "presentations_contact_submission_id_key_r1226b";
ALTER INDEX "presentations_contact_presente_id_key" RENAME TO "presentations_contact_presente_id_key_r1226b";
ALTER INDEX "presentations_contact_presentateur_id_idx" RENAME TO "presentations_contact_presentateur_id_idx_r1226b";
ALTER TABLE "presentations_contact" RENAME TO "presentations_contact_r1226b";
ALTER TABLE "challenges_remises_lots" RENAME CONSTRAINT "challenges_remises_lots_pkey" TO "challenges_remises_lots_pkey_r1226b";
ALTER TABLE "challenges_remises_lots" RENAME CONSTRAINT "challenges_remises_lots_adresse_videe_check" TO "challenges_remises_lots_adresse_videe_check_r1226b";
ALTER TABLE "challenges_remises_lots" RENAME CONSTRAINT "challenges_remises_lots_rang_check" TO "challenges_remises_lots_rang_check_r1226b";
ALTER TABLE "challenges_remises_lots" RENAME CONSTRAINT "challenges_remises_lots_type_check" TO "challenges_remises_lots_type_check_r1226b";
ALTER TABLE "challenges_remises_lots" RENAME CONSTRAINT "challenges_remises_lots_valeur_check" TO "challenges_remises_lots_valeur_check_r1226b";
ALTER TABLE "challenges_remises_lots" RENAME CONSTRAINT "challenges_remises_lots_cout_check" TO "challenges_remises_lots_cout_check_r1226b";
ALTER TABLE "challenges_remises_lots" RENAME CONSTRAINT "challenges_remises_lots_statut_check" TO "challenges_remises_lots_statut_check_r1226b";
ALTER TABLE "challenges_remises_lots" RENAME CONSTRAINT "challenges_remises_lots_remis_prouve_check" TO "challenges_remises_lots_remis_prouve_check_r1226b";
ALTER TABLE "challenges_remises_lots" RENAME CONSTRAINT "challenges_remises_lots_refus_motive_check" TO "challenges_remises_lots_refus_motive_check_r1226b";
ALTER INDEX "challenges_remises_lots_un_en_cours_uniq" RENAME TO "challenges_remises_lots_un_en_cours_uniq_r1226b";
ALTER INDEX "challenges_remises_lots_prime_id_idx" RENAME TO "challenges_remises_lots_prime_id_idx_r1226b";
ALTER INDEX "challenges_remises_lots_statut_idx" RENAME TO "challenges_remises_lots_statut_idx_r1226b";
ALTER TABLE "challenges_remises_lots" RENAME TO "challenges_remises_lots_r1226b";
ALTER TABLE "challenges_enveloppes" RENAME CONSTRAINT "challenges_enveloppes_pkey" TO "challenges_enveloppes_pkey_r1226b";
ALTER TABLE "challenges_enveloppes" RENAME CONSTRAINT "challenges_enveloppes_annee_check" TO "challenges_enveloppes_annee_check_r1226b";
ALTER TABLE "challenges_enveloppes" RENAME CONSTRAINT "challenges_enveloppes_bloc_check" TO "challenges_enveloppes_bloc_check_r1226b";
ALTER TABLE "challenges_enveloppes" RENAME CONSTRAINT "challenges_enveloppes_montant_check" TO "challenges_enveloppes_montant_check_r1226b";
ALTER TABLE "challenges_enveloppes" RENAME CONSTRAINT "challenges_enveloppes_alerte_check" TO "challenges_enveloppes_alerte_check_r1226b";
ALTER INDEX "challenges_enveloppes_annee_bloc_key" RENAME TO "challenges_enveloppes_annee_bloc_key_r1226b";
ALTER TABLE "challenges_enveloppes" RENAME TO "challenges_enveloppes_r1226b";
ALTER TABLE "challenges_decisions_journees" RENAME CONSTRAINT "challenges_decisions_journees_pkey" TO "challenges_decisions_journees_pkey_r1226b";
ALTER TABLE "challenges_decisions_journees" RENAME CONSTRAINT "challenges_decisions_journees_decision_check" TO "challenges_decisions_journees_decision_check_r1226b";
ALTER TABLE "challenges_decisions_journees" RENAME CONSTRAINT "challenges_decisions_journees_nombre_check" TO "challenges_decisions_journees_nombre_check_r1226b";
ALTER TABLE "challenges_decisions_journees" RENAME CONSTRAINT "challenges_decisions_journees_motif_check" TO "challenges_decisions_journees_motif_check_r1226b";
ALTER INDEX "challenges_decisions_journees_une_par_facture_key" RENAME TO "challenges_decisions_journees_une_par_facture_key_r1226b";
ALTER INDEX "challenges_decisions_journees_apporteur_id_idx" RENAME TO "challenges_decisions_journees_apporteur_id_idx_r1226b";
ALTER TABLE "challenges_decisions_journees" RENAME TO "challenges_decisions_journees_r1226b";
COMMIT;
