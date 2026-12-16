-- Paiements d'apporteurs par Telegram (plan PLAN-PAIEMENTS-TELEGRAM, fiche F1) : DEUX tables techniques NEUVES.
-- Ajout seul : CREATE TABLE / CREATE INDEX, aucun ALTER ni DROP sur l'existant, aucune énumération, aucune clé
-- étrangère (fenêtre app/worker : le code qui les lit tolère leur absence, P2021). `paye_via` est un texte.
-- Le jeton n'est jamais gardé : seule son empreinte sha256 l'est.
CREATE TABLE IF NOT EXISTS "apporteur_paiement_telegram" (
    "id" UUID NOT NULL,
    "autofacture_numero" VARCHAR(40) NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "chat_id" VARCHAR(64) NOT NULL,
    "message_id" INTEGER,
    "annonce_at" TIMESTAMPTZ(3),
    "rappel_j3_at" TIMESTAMPTZ(3),
    "rappel_j5_at" TIMESTAMPTZ(3),
    "rappel_j0_at" TIMESTAMPTZ(3),
    "paye_at" TIMESTAMPTZ(3),
    "paye_via" VARCHAR(16),
    "paye_par_admin_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "apporteur_paiement_telegram_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_paiement_telegram_autofacture_numero_key"
    ON "apporteur_paiement_telegram"("autofacture_numero");
CREATE INDEX IF NOT EXISTS "apporteur_paiement_telegram_apporteur_idx"
    ON "apporteur_paiement_telegram"("apporteur_id");

CREATE TABLE IF NOT EXISTS "apporteur_paiement_telegram_jeton" (
    "empreinte" CHAR(64) NOT NULL,
    "action" VARCHAR(32) NOT NULL,
    "autofacture_numero" VARCHAR(40) NOT NULL,
    "telegram_user_id" VARCHAR(32),
    "montant_cents" INTEGER NOT NULL,
    "expire_at" TIMESTAMPTZ(3) NOT NULL,
    "consomme_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "apporteur_paiement_telegram_jeton_pkey" PRIMARY KEY ("empreinte")
);

CREATE INDEX IF NOT EXISTS "apporteur_paiement_telegram_jeton_expire_idx"
    ON "apporteur_paiement_telegram_jeton"("expire_at");
