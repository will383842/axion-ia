-- Annonce par e-mail et affiche d'un challenge (plan apporteurs-challenge-annonce-et-affiche, § 4 ; fiches A1 et A2).
-- AJOUT SEUL : cinq colonnes nullables SANS valeur par défaut, une table neuve, aucune clé étrangère, aucune énumération Postgres.
-- La migration n'ÉCRIT AUCUNE LIGNE : tout challenge déjà en base garde `annonce_decision` vide, donc « jamais d'annonce ».
-- Fenêtre app/worker : les lecteurs du worker et de l'export tolèrent la table absente (P2021) ; le constat des primes ne demande que ses colonnes (select), donc aucune colonne absente (P2022). La migration n'est encore appliquée nulle part.

ALTER TABLE "challenges_apporteur"
  ADD COLUMN "annonce_decision" VARCHAR(20),
  ADD COLUMN "annonce_decidee_par" VARCHAR(64),
  ADD COLUMN "annonce_decidee_at" TIMESTAMPTZ(3),
  ADD COLUMN "annonce_terminee_at" TIMESTAMPTZ(3),
  ADD COLUMN "affiche" JSONB;

-- Vide = jamais d'annonce. `annonce_decidee_at` est un INSTANT : rien ici n'impose d'attendre le lendemain.
ALTER TABLE "challenges_apporteur"
  ADD CONSTRAINT "challenges_apporteur_annonce_decision_check"
  CHECK ("annonce_decision" IS NULL OR "annonce_decision" IN ('a_envoyer', 'envoyee', 'expiree', 'annulee'));

-- Une ligne = cet apporteur est traité pour ce challenge, pour toujours (première des trois barrières « une seule fois »).
CREATE TABLE "challenges_annonces" (
    "challenge_id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "issue" VARCHAR(20) NOT NULL,
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "challenges_annonces_pkey" PRIMARY KEY ("challenge_id", "apporteur_id"),
    CONSTRAINT "challenges_annonces_issue_check" CHECK ("issue" IN ('envoye', 'en_validation', 'retenu', 'fiche_retiree', 'deja_au_journal'))
);
