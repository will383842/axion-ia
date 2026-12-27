-- Espace client entreprise, M1 (ADR 0086, lot L2) : qui a accès, les liens d'entrée, les sessions.
-- AJOUT SEUL : trois tables neuves, aucune énumération Postgres, aucune colonne sur une table
-- existante, aucune ligne écrite. L'espace reste éteint : aucun code ne crée encore de ligne.
--
-- Un jeton n'est JAMAIS gardé en clair : `token_hash` est son empreinte SHA-256 (hacher-token.ts), et
-- un CHECK refuse toute autre forme.
--
-- Clé composée (contact_id, client_id) → client_contacts(id, client_id), comme ses voisines du dossier
-- client : un membre ne peut pas viser le contact d'une AUTRE fiche. ON UPDATE CASCADE et DEFERRABLE :
-- une fusion de fiches déplace les personnes, et RESTRICT la ferait échouer dès qu'un membre existe.
-- Ce n'est pas un risque : la fusion retire les membres AVANT de déplacer les personnes (fusionner.ts).
--
-- Fenêtre app/worker : le worker ne lit pas ces tables ; l'ancien client Prisma les ignore.
-- Retour arrière : `rollback.sql`.

CREATE TABLE "espace_client_membres" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "client_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "invite_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "invite_par" UUID,
    "retire_le" TIMESTAMPTZ(3),
    "retire_motif" VARCHAR(20),
    "derniere_connexion_le" TIMESTAMPTZ(3),
    "liste_confirmee_le" TIMESTAMPTZ(3),

    CONSTRAINT "espace_client_membres_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "espace_client_membres_role_check"
      CHECK ("role" IN ('responsable', 'facturation', 'formation_rh', 'lecteur')),
    CONSTRAINT "espace_client_membres_retire_motif_check"
      CHECK ("retire_motif" IN ('retrait', 'contact_parti', 'fusion', 'fiche_archivee',
             'effacement', 'dormant', 'acces_coupes')),
    CONSTRAINT "espace_client_membres_retrait_motive_check"
      CHECK (("retire_le" IS NULL) = ("retire_motif" IS NULL)),
    CONSTRAINT "espace_client_membres_client_id_fkey"
      FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "espace_client_membres_contact_meme_client"
      FOREIGN KEY ("contact_id", "client_id") REFERENCES "client_contacts"("id", "client_id")
      ON DELETE RESTRICT ON UPDATE CASCADE DEFERRABLE INITIALLY IMMEDIATE
);
CREATE INDEX "espace_client_membres_client_id_idx" ON "espace_client_membres"("client_id");
CREATE INDEX "espace_client_membres_contact_id_client_id_idx"
  ON "espace_client_membres"("contact_id", "client_id");
-- Un seul membre vivant par personne et par fiche (SQL brut : index partiel).
CREATE UNIQUE INDEX "espace_client_membres_un_vivant_par_contact"
  ON "espace_client_membres"("client_id", "contact_id") WHERE "retire_le" IS NULL;

-- `cree_le` sert au plafond « 3 liens par membre et par heure », lu dans cette table.
CREATE TABLE "espace_client_liens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "membre_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "nature" VARCHAR(20) NOT NULL,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "used_at" TIMESTAMPTZ(3),

    CONSTRAINT "espace_client_liens_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "espace_client_liens_token_hash_check" CHECK ("token_hash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "espace_client_liens_nature_check" CHECK ("nature" IN ('invitation', 'redemande')),
    CONSTRAINT "espace_client_liens_membre_id_fkey"
      FOREIGN KEY ("membre_id") REFERENCES "espace_client_membres"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "espace_client_liens_token_hash_key" ON "espace_client_liens"("token_hash");
CREATE INDEX "espace_client_liens_membre_id_cree_le_idx"
  ON "espace_client_liens"("membre_id", "cree_le");

CREATE TABLE "espace_client_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "membre_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "last_used_at" TIMESTAMPTZ(3),

    CONSTRAINT "espace_client_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "espace_client_sessions_token_hash_check" CHECK ("token_hash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "espace_client_sessions_membre_id_fkey"
      FOREIGN KEY ("membre_id") REFERENCES "espace_client_membres"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "espace_client_sessions_token_hash_key" ON "espace_client_sessions"("token_hash");
CREATE INDEX "espace_client_sessions_membre_id_idx" ON "espace_client_sessions"("membre_id");
