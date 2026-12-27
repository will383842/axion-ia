-- « Ma liste » et carnet de l'apporteur : les entreprises, leurs interlocuteurs, et la copie de chaque
-- contact transmis.
-- AJOUT SEUL : trois tables neuves, aucune clé étrangère, aucune énumération Postgres. La migration
-- n'écrit aucune ligne et ne touche à aucun objet existant. Aucune autre migration n'est requise.
--
-- Fenêtre app/worker : aucun code ne lit ni n'écrit encore ces tables ; l'ancien client Prisma les
-- ignore. Le code qui viendra doit tolérer leur absence (P2021).
--
-- Chiffrées par le code (encryptPii) : `note`, `prenom`, `nom`, `fonction`, `email_chiffre`,
-- `telephone_chiffre`, `charge_chiffree`. Rien ne s'efface tout seul ; effacer = vider les champs et
-- dater la ligne. Retour arrière : `rollback.sql`.

CREATE TABLE IF NOT EXISTS "apporteur_liste" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "apporteur_id" UUID NOT NULL,
    "denomination" TEXT,
    "siren" CHAR(9),
    "siret" CHAR(14),
    "code_postal" VARCHAR(10),
    "ville" TEXT,
    "site_web" TEXT,
    "est_media" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retiree_le" TIMESTAMPTZ(3),
    "efface_le" TIMESTAMPTZ(3),

    CONSTRAINT "apporteur_liste_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "apporteur_liste_denomination_check"
      CHECK ("denomination" IS NOT NULL OR "efface_le" IS NOT NULL),
    CONSTRAINT "apporteur_liste_siren_check" CHECK ("siren" ~ '^[0-9]{9}$'),
    CONSTRAINT "apporteur_liste_siret_check" CHECK ("siret" ~ '^[0-9]{14}$'),
    CONSTRAINT "apporteur_liste_note_videe_check"
      CHECK (("retiree_le" IS NULL AND "efface_le" IS NULL) OR "note" IS NULL)
);
CREATE INDEX IF NOT EXISTS "apporteur_liste_apporteur_id_idx" ON "apporteur_liste"("apporteur_id");
-- Une entreprise une seule fois dans la liste active d'un apporteur (SQL brut : index partiel).
CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_liste_siren_actif_uniq"
  ON "apporteur_liste"("apporteur_id", "siren")
  WHERE "siren" IS NOT NULL AND "retiree_le" IS NULL AND "efface_le" IS NULL;

CREATE TABLE IF NOT EXISTS "apporteur_liste_interlocuteurs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "apporteur_id" UUID NOT NULL,
    "liste_id" UUID NOT NULL,
    "prenom" TEXT,
    "nom" TEXT,
    "fonction" TEXT,
    "email_chiffre" TEXT,
    "telephone_chiffre" TEXT,
    "email_hash" VARCHAR(64),
    "phone_hash" VARCHAR(64),
    "bloque_le" TIMESTAMPTZ(3),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "efface_le" TIMESTAMPTZ(3),

    CONSTRAINT "apporteur_liste_interlocuteurs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "apporteur_liste_interlocuteurs_nom_check"
      CHECK ("nom" IS NOT NULL OR "efface_le" IS NOT NULL),
    CONSTRAINT "apporteur_liste_interlocuteurs_efface_check"
      CHECK ("efface_le" IS NULL OR ("prenom" IS NULL AND "nom" IS NULL AND "fonction" IS NULL
             AND "email_chiffre" IS NULL AND "telephone_chiffre" IS NULL))
);
CREATE INDEX IF NOT EXISTS "apporteur_liste_interlocuteurs_apporteur_id_idx"
  ON "apporteur_liste_interlocuteurs"("apporteur_id");
CREATE INDEX IF NOT EXISTS "apporteur_liste_interlocuteurs_liste_id_idx"
  ON "apporteur_liste_interlocuteurs"("liste_id");
CREATE INDEX IF NOT EXISTS "apporteur_liste_interlocuteurs_email_hash_idx"
  ON "apporteur_liste_interlocuteurs"("email_hash");
CREATE INDEX IF NOT EXISTS "apporteur_liste_interlocuteurs_phone_hash_idx"
  ON "apporteur_liste_interlocuteurs"("phone_hash");

CREATE TABLE IF NOT EXISTS "apporteur_transmissions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "apporteur_id" UUID NOT NULL,
    "liste_id" UUID NOT NULL,
    "interlocuteur_id" UUID,
    "charge_chiffree" TEXT NOT NULL,
    "empreinte" CHAR(64) NOT NULL,
    "atteste_information_art13" BOOLEAN NOT NULL,
    "etat" VARCHAR(16) NOT NULL DEFAULT 'a_envoyer',
    "event_id" UUID NOT NULL,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "envoyee_le" TIMESTAMPTZ(3),
    "prise_en_compte_le" TIMESTAMPTZ(3),
    "dernier_essai_le" TIMESTAMPTZ(3),
    "dernier_code" VARCHAR(32),
    "essais" INTEGER NOT NULL DEFAULT 0,
    "efface_le" TIMESTAMPTZ(3),

    CONSTRAINT "apporteur_transmissions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "apporteur_transmissions_attestation_check" CHECK ("atteste_information_art13"),
    CONSTRAINT "apporteur_transmissions_etat_check"
      CHECK ("etat" IN ('a_envoyer', 'envoyee', 'prise_en_compte', 'retiree')),
    CONSTRAINT "apporteur_transmissions_essais_check" CHECK ("essais" >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_transmissions_event_id_key"
  ON "apporteur_transmissions"("event_id");
CREATE INDEX IF NOT EXISTS "apporteur_transmissions_apporteur_id_empreinte_idx"
  ON "apporteur_transmissions"("apporteur_id", "empreinte");
CREATE INDEX IF NOT EXISTS "apporteur_transmissions_etat_cree_le_idx"
  ON "apporteur_transmissions"("etat", "cree_le");
CREATE INDEX IF NOT EXISTS "apporteur_transmissions_interlocuteur_id_idx"
  ON "apporteur_transmissions"("interlocuteur_id");
