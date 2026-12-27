-- M-CH1, challenges 2027 : paliers, versements, origine des ventes, réglages, historique.
-- AJOUT SEUL : colonnes nullables SANS valeur par défaut et un index sur les deux tables existantes, cinq
-- tables neuves, aucune énumération Postgres. La migration n'écrit aucune ligne. Personne ne lit encore ces objets.
-- UNE FONCTION EXISTANTE REDÉFINIE : « une prime par période » ne compare plus que des challenges de même niveau
-- (nul = mensuel). Tous les niveaux sont nuls à la pose : comportement identique. `rollback.sql` remet l'ancienne.
-- Deux gardes neuves : l'historique est en ajout seul, un versement ne se supprime pas.
-- Fenêtre de mise en ligne : l'ANCIEN client Prisma ignore ces colonnes et continue de lire et d'écrire. Le NOUVEAU
-- client sur une base pas encore migrée échoue (P2022) sur toute lecture sans `select` : après la mise en ligne,
-- vérifier en base que la colonne `niveau` existe, un déploiement vert ne suffit pas.

ALTER TABLE "challenges_apporteur" ADD COLUMN "niveau" VARCHAR(30),
  ADD COLUMN "version" INTEGER,
  ADD COLUMN "produits_eligibles" JSONB,
  ADD COLUMN "prix_net_minimum_cents" INTEGER,
  ADD COLUMN "duree_individuelle_jours" INTEGER,
  ADD COLUMN "depart_au_plus_tot_le" DATE,
  ADD COLUMN "carence_jours" INTEGER,
  ADD COLUMN "plafond_beneficiaires" INTEGER,
  ADD COLUMN "fenetre_mois" INTEGER,
  ADD COLUMN "entrants_depuis" DATE,
  ADD COLUMN "entrants_jusqu_au" DATE,
  ADD COLUMN "type_ligne" VARCHAR(20),
  ADD COLUMN "afficher_marches_neutres" BOOLEAN,
  ADD COLUMN "cumul_mention" BOOLEAN,
  ADD COLUMN "periode_libelle" VARCHAR(80),
  ADD COLUMN "theme" VARCHAR(80),
  ADD COLUMN "saison" VARCHAR(40),
  ADD COLUMN "couleur_famille" VARCHAR(40),
  ADD COLUMN "accroche_email" VARCHAR(200),
  ADD COLUMN "publication_programmee_le" TIMESTAMPTZ(3),
  ADD COLUMN "programmee_par" VARCHAR(64),
  ADD COLUMN "programmee_at" TIMESTAMPTZ(3),
  ADD COLUMN "programmee_empreinte" CHAR(64),
  ADD COLUMN "programmee_deja_commence" BOOLEAN,
  ADD COLUMN "suspendu_le" TIMESTAMPTZ(3),
  ADD COLUMN "suspendu_par" VARCHAR(64),
  ADD COLUMN "suspension_motif" VARCHAR(300);
ALTER TABLE "challenges_apporteur" ADD CONSTRAINT "challenges_apporteur_niveau_check"
  CHECK ("niveau" IN ('mensuel', 'temps_fort', 'demarrage', 'annuel', 'cooptation', 'entrants_decembre'));
ALTER TABLE "challenges_apporteur" ADD CONSTRAINT "challenges_apporteur_type_ligne_check"
  CHECK ("type_ligne" IN ('marches', 'etapes_passees', 'presentes'));
ALTER TABLE "challenges_apporteur" ADD CONSTRAINT "challenges_apporteur_prix_minimum_check"
  CHECK ("prix_net_minimum_cents" > 0);

ALTER TABLE "challenges_primes" ADD COLUMN "palier_rang" SMALLINT,
  ADD COLUMN "montant_ht_cents" INTEGER,
  ADD COLUMN "version_reglement" INTEGER,
  ADD COLUMN "empreinte_reglement" CHAR(64),
  ADD COLUMN "payable_le" DATE,
  ADD COLUMN "fenetre_debut_le" DATE,
  ADD COLUMN "fenetre_fin_le" DATE,
  ADD COLUMN "fenetre_paiement_jusqu_au" DATE,
  ADD COLUMN "creee_par" VARCHAR(64);
CREATE INDEX "challenges_primes_apporteur_id_idx" ON "challenges_primes"("apporteur_id");
ALTER TABLE "challenges_primes" ADD CONSTRAINT "challenges_primes_palier_rang_check"
  CHECK ("palier_rang" >= 1);
ALTER TABLE "challenges_primes" ADD CONSTRAINT "challenges_primes_montant_check"
  CHECK ("montant_ht_cents" > 0);

CREATE TABLE "challenges_paliers" (
    "id" UUID NOT NULL,
    "challenge_id" UUID NOT NULL,
    "version_reglement" INTEGER NOT NULL DEFAULT 1,
    "rang" SMALLINT NOT NULL,
    "seuil_journees" SMALLINT NOT NULL,
    "montant_ht_cents" INTEGER NOT NULL,
    "libelle" VARCHAR(120) NOT NULL,
    "type_recompense" VARCHAR(20) NOT NULL DEFAULT 'argent',
    "libelle_recompense" VARCHAR(200),
    "valeur_ht_cents" INTEGER,
    "image_url" VARCHAR(500),
    "conditions_remise" VARCHAR(1000),
    "utiliser_avant_le" DATE,
    "lots_au_choix" JSONB,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "challenges_paliers_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "challenges_paliers_rang_check" CHECK ("rang" >= 1),
    CONSTRAINT "challenges_paliers_seuil_check" CHECK ("seuil_journees" > 0),
    CONSTRAINT "challenges_paliers_montant_check" CHECK ("montant_ht_cents" > 0),
    CONSTRAINT "challenges_paliers_type_check" CHECK ("type_recompense" IN ('argent', 'bon_achat', 'coffret', 'voyage', 'objet', 'autre'))
);
CREATE UNIQUE INDEX "challenges_paliers_version_rang_key" ON "challenges_paliers"("challenge_id", "version_reglement", "rang");
CREATE UNIQUE INDEX "challenges_paliers_version_seuil_key" ON "challenges_paliers"("challenge_id", "version_reglement", "seuil_journees");

CREATE TABLE "challenges_primes_versements" (
    "id" UUID NOT NULL,
    "prime_id" UUID NOT NULL,
    "palier_rang" SMALLINT NOT NULL,
    "montant_ht_cents" INTEGER NOT NULL,
    "statut" VARCHAR(20) NOT NULL DEFAULT 'a_valider',
    "commission_id" UUID,
    "decidee_par" VARCHAR(64),
    "decidee_at" TIMESTAMPTZ(3),
    "motif" VARCHAR(300),
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "maj_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "challenges_primes_versements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "challenges_primes_versements_rang_check" CHECK ("palier_rang" >= 1),
    CONSTRAINT "challenges_primes_versements_montant_check" CHECK ("montant_ht_cents" > 0),
    CONSTRAINT "challenges_primes_versements_statut_check" CHECK ("statut" IN ('a_valider', 'validee', 'refusee', 'a_reprendre', 'reprise'))
);
CREATE UNIQUE INDEX "challenges_primes_versements_prime_id_palier_rang_key" ON "challenges_primes_versements"("prime_id", "palier_rang");
CREATE INDEX "challenges_primes_versements_statut_idx" ON "challenges_primes_versements"("statut");

CREATE TABLE "ventes_origine" (
    "id" UUID NOT NULL,
    "facture_id" UUID NOT NULL,
    "origine" VARCHAR(30) NOT NULL,
    "preuve" VARCHAR(500),
    "motif" VARCHAR(300),
    "posee_par" VARCHAR(64),
    "posee_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "maj_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ventes_origine_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ventes_origine_origine_check" CHECK ("origine" IN ('trouvee_par_apporteur', 'trouvee_par_axion'))
);
CREATE UNIQUE INDEX "ventes_origine_facture_id_key" ON "ventes_origine"("facture_id");

CREATE TABLE "challenges_reglages" (
    "cle" VARCHAR(60) NOT NULL,
    "valeur" JSONB NOT NULL,
    "modifie_par" VARCHAR(64),
    "modifie_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "motif" VARCHAR(300),

    CONSTRAINT "challenges_reglages_pkey" PRIMARY KEY ("cle")
);

CREATE TABLE "challenges_historique" (
    "id" UUID NOT NULL,
    "objet_type" VARCHAR(30) NOT NULL,
    "objet_id" VARCHAR(64) NOT NULL,
    "avant" JSONB,
    "apres" JSONB,
    "auteur" VARCHAR(64),
    "motif" VARCHAR(300),
    "preuve" VARCHAR(500),
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "challenges_historique_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "challenges_historique_objet_idx" ON "challenges_historique"("objet_type", "objet_id", "cree_at");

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

CREATE OR REPLACE FUNCTION "challenges_historique_ajout_seul"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'challenges_historique : journal en ajout seul';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "challenges_historique_ajout_seul_trg"
  BEFORE UPDATE OR DELETE ON "challenges_historique"
  FOR EACH ROW EXECUTE FUNCTION "challenges_historique_ajout_seul"();
CREATE OR REPLACE FUNCTION "challenges_primes_versements_pas_de_delete"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'challenges_primes_versements : un versement ne se supprime pas';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "challenges_primes_versements_pas_de_delete_trg"
  BEFORE DELETE ON "challenges_primes_versements"
  FOR EACH ROW EXECUTE FUNCTION "challenges_primes_versements_pas_de_delete"();
