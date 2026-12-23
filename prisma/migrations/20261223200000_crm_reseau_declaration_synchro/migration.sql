-- Suivi de l'envoi au CRM Pro des déclarations de prospect, UNE ligne par présentation
-- (dates d'envoi, d'acquittement, de refus et du dernier essai, résultat, code, nombre d'essais).
-- ADDITIVE : une table nouvelle et rien d'autre. Aucune clé étrangère (voulu), aucune table
-- existante modifiée, aucune énumération, aucune donnée touchée, aucune forme de job BullMQ changée.
-- Aucune donnée personnelle.
-- RÉ-EXÉCUTABLE : IF NOT EXISTS.
-- Migration livrée SEULE, AVANT le code qui l'écrit (deux conteneurs app/worker : le worker peut
-- tourner du code sans la table ; aucun code ne la lit ou l'écrit ici).
-- Retour arrière (JAMAIS exécuté par défaut) :
--   DROP TABLE "crm_reseau_declaration_synchro";
CREATE TABLE IF NOT EXISTS "crm_reseau_declaration_synchro" (
    "presentation_id"  UUID NOT NULL,
    "emis_le"          TIMESTAMPTZ(3),
    "acquitte_le"      TIMESTAMPTZ(3),
    "refuse_le"        TIMESTAMPTZ(3),
    "dernier_essai_le" TIMESTAMPTZ(3),
    "resultat"         VARCHAR(64),
    "dernier_code"     VARCHAR(32),
    "essais"           INTEGER NOT NULL DEFAULT 0,
    "created_at"       TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"       TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "crm_reseau_declaration_synchro_pkey" PRIMARY KEY ("presentation_id")
);
