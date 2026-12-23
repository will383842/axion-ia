-- Fiche V2-22 : état de la synchro vers le CRM Pro de la fiche d'un apporteur contresigné,
-- UNE ligne par apporteur (nombre d'acquittements, dernier envoi acquitté, dernier refus, dernier essai,
-- dernier changement vu du CRM).
-- ADDITIVE : une table nouvelle et rien d'autre. Aucune clé étrangère (voulu), aucune table
-- existante modifiée, aucune énumération, aucune donnée touchée, aucune forme de job BullMQ changée.
-- Ni nom, ni e-mail, ni téléphone, ni IBAN, ni commission.
-- RÉ-EXÉCUTABLE : IF NOT EXISTS.
-- Migration livrée SEULE, AVANT le code qui l'écrit (deux conteneurs app/worker : le worker peut
-- tourner du code sans la table ; aucun code ne la lit ou l'écrit ici).
-- Retour arrière (JAMAIS exécuté par défaut) :
--   DROP TABLE "crm_reseau_synchro";
CREATE TABLE IF NOT EXISTS "crm_reseau_synchro" (
    "apporteur_id"          UUID NOT NULL,
    "version"               INTEGER NOT NULL DEFAULT 0,
    "empreinte"             VARCHAR(64),
    "empreinte_indicateurs" VARCHAR(64),
    "emis_le"               TIMESTAMPTZ(3),
    "crm_vu_le"             TIMESTAMPTZ(3),
    "crm_empreinte"         VARCHAR(64),
    "acquitte_le"           TIMESTAMPTZ(3),
    "empreinte_refusee"     VARCHAR(64),
    "refuse_le"             TIMESTAMPTZ(3),
    "dernier_code"          VARCHAR(32),
    "dernier_essai_le"      TIMESTAMPTZ(3),
    "created_at"            TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"            TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "crm_reseau_synchro_pkey" PRIMARY KEY ("apporteur_id")
);
