-- Retours du réseau (CRM Pro) : deux tables techniques, vides.
--   apporteur_reseau_opposition : UNE ligne par apporteur, son opposition reçue du CRM.
--   crm_reseau_dementi          : UNE ligne par présentation démentie, et le suivi de son envoi.
-- ADDITIVE : deux tables nouvelles et rien d'autre. Aucune clé étrangère (voulu), aucune table
-- existante modifiée, aucune énumération, aucune donnée touchée, aucune forme de job BullMQ changée.
-- Ni nom, ni adresse (postale ou e-mail), ni téléphone, ni IBAN, ni commission.
-- RÉ-EXÉCUTABLE : IF NOT EXISTS.
-- Migration livrée SEULE, AVANT le code qui l'écrit (deux conteneurs app/worker : le worker peut
-- tourner du code sans les tables ; aucun code ne les lit ou les écrit ici).
-- Retour arrière (JAMAIS exécuté par défaut) :
--   DROP TABLE "apporteur_reseau_opposition";
--   DROP TABLE "crm_reseau_dementi";
CREATE TABLE IF NOT EXISTS "apporteur_reseau_opposition" (
    "apporteur_id" UUID NOT NULL,
    "opposee_le"   TIMESTAMPTZ(3) NOT NULL,
    "source"       TEXT NOT NULL,
    "event_id"     TEXT,
    "created_at"   TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"   TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "apporteur_reseau_opposition_pkey" PRIMARY KEY ("apporteur_id"),
    CONSTRAINT "apporteur_reseau_opposition_source_check" CHECK ("source" IN ('crm_optout', 'crm_newsletter'))
);

CREATE TABLE IF NOT EXISTS "crm_reseau_dementi" (
    "presentation_id"  UUID NOT NULL,
    "dementi_par"      TEXT NOT NULL,
    "saisi_le"         TIMESTAMPTZ(3) NOT NULL,
    "confirme_le"      TIMESTAMPTZ(3),
    "emis_le"          TIMESTAMPTZ(3),
    "acquitte_le"      TIMESTAMPTZ(3),
    "resultat"         TEXT,
    "refuse_le"        TIMESTAMPTZ(3),
    "dernier_code"     TEXT,
    "dernier_essai_le" TIMESTAMPTZ(3),
    "essais"           INTEGER NOT NULL DEFAULT 0,
    "created_at"       TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"       TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "crm_reseau_dementi_pkey" PRIMARY KEY ("presentation_id"),
    CONSTRAINT "crm_reseau_dementi_dementi_par_check" CHECK ("dementi_par" IN ('entreprise', 'personne'))
);
