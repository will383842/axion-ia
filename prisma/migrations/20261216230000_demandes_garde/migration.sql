-- Demandes de clients pour les apporteurs, régime « garde » (lot L2) : UNE migration, additive et nullable.
-- (a) team_member_demandes : colonnes de la garde, du second essai, du témoin client, de la vérification et de la dérogation.
-- (b) apporteur_blocages_declaration : l'interdiction de redéclarer (60 jours / 6 mois). Sans clé étrangère.
-- (c) apporteur_indisponibilites : les jours d'absence d'un apporteur. Sans clé étrangère.
-- Aucune énumération Postgres, aucun CHECK : les valeurs fermées sont des textes dont la liste est tenue par le code
-- (fenêtre app/worker : une valeur ajoutée côté code ne doit jamais exiger de migration). Aucune donnée touchée.
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "regime" VARCHAR(20);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "garde_jusqu_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "promesse_client_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "rappel_garde_envoye_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "rappel_personne_issue" VARCHAR(20);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "second_essai_avant_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "second_essai_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "second_essai_issue" VARCHAR(20);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "client_creneau" VARCHAR(40);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "client_creneau_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "client_temoin_envoye_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "client_rien_recu_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "verification" VARCHAR(20);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "verification_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "verification_par" VARCHAR(64);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "derogation_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "derogation_par" VARCHAR(64);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "derogation_motif" TEXT;
CREATE INDEX IF NOT EXISTS "team_member_demandes_garde_jusqu_at_idx" ON "team_member_demandes"("garde_jusqu_at");

CREATE TABLE IF NOT EXISTS "apporteur_blocages_declaration" (
    "id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "siren" CHAR(9),
    "empreinte_email" VARCHAR(64),
    "demande_id" UUID NOT NULL,
    "motif" VARCHAR(30) NOT NULL,
    "debut_at" TIMESTAMPTZ(3) NOT NULL,
    "fin_at" TIMESTAMPTZ(3) NOT NULL,
    "six_mois_at" TIMESTAMPTZ(3),
    "leve_at" TIMESTAMPTZ(3),
    "leve_par" VARCHAR(64),
    "leve_motif" TEXT,
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "apporteur_blocages_declaration_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_blocages_declaration_demande_id_key" ON "apporteur_blocages_declaration"("demande_id");
CREATE INDEX IF NOT EXISTS "apporteur_blocages_declaration_apporteur_id_siren_idx" ON "apporteur_blocages_declaration"("apporteur_id", "siren");
CREATE INDEX IF NOT EXISTS "apporteur_blocages_declaration_apporteur_id_empreinte_email_idx" ON "apporteur_blocages_declaration"("apporteur_id", "empreinte_email");
CREATE INDEX IF NOT EXISTS "apporteur_blocages_declaration_fin_at_idx" ON "apporteur_blocages_declaration"("fin_at");

CREATE TABLE IF NOT EXISTS "apporteur_indisponibilites" (
    "id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "debut_jour" DATE NOT NULL,
    "fin_jour" DATE NOT NULL,
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "annulee_at" TIMESTAMPTZ(3),
    CONSTRAINT "apporteur_indisponibilites_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "apporteur_indisponibilites_apporteur_id_fin_jour_idx" ON "apporteur_indisponibilites"("apporteur_id", "fin_jour");
