-- Changement d'adresse e-mail d'un apporteur (plan 2026-12-12, lot 1 : socle SANS émetteur).
-- ADDITIF SEUL, compatible avec les DEUX conteneurs (app et worker) : UNE table neuve, aucune clé étrangère,
-- aucune colonne ajoutée à une table existante, aucune énumération Postgres (le statut est un texte contraint),
-- aucun DROP ni ALTER d'une table existante. Rien n'écrit ni ne lit cette table avant le lot 2 (et seulement
-- interrupteur allumé) ; tout lecteur tolère la table absente (P2021).
-- Retour arrière : la table reste en place (aucun lecteur, aucun écrivain tant que l'interrupteur est éteint).

CREATE TABLE "apporteur_changements_email" (
  "id" UUID NOT NULL,
  "apporteur_id" UUID NOT NULL,
  "statut" VARCHAR(16) NOT NULL DEFAULT 'a_confirmer',
  "origine" VARCHAR(8) NOT NULL,
  "acteur_id" UUID,
  -- Adresses chiffrées `encryptPii` v2 (donnée liée `changement-email:<id>:ancien|nouvel`). NULL seulement après
  -- l'effacement RGPD (`efface_at` posé). Jamais en clair (CHECK ci-dessous).
  "ancien_email" TEXT,
  "nouvel_email" TEXT,
  "ancien_email_hash" VARCHAR(64),
  "nouvel_email_hash" VARCHAR(64),
  -- Versions masquées (`n***@domaine`), affichables en console et dans les e-mails.
  "ancien_masque" VARCHAR(120) NOT NULL,
  "nouveau_masque" VARCHAR(120) NOT NULL,
  "adresse_deja_prise" BOOLEAN NOT NULL DEFAULT false,
  "demandee_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "demande_ip_hash" VARCHAR(64),
  "demande_navigateur" VARCHAR(80),
  "confirmee_at" TIMESTAMPTZ(3),
  "confirmation_ip_hash" VARCHAR(64),
  "confirmation_navigateur" VARCHAR(80),
  "opposee_at" TIMESTAMPTZ(3),
  "opposition_ip_hash" VARCHAR(64),
  "opposition_navigateur" VARCHAR(80),
  "annulee_at" TIMESTAMPTZ(3),
  "remplacee_at" TIMESTAMPTZ(3),
  "expiree_at" TIMESTAMPTZ(3),
  "abandonnee_at" TIMESTAMPTZ(3),
  "motif_abandon" VARCHAR(40),
  "efface_at" TIMESTAMPTZ(3),
  CONSTRAINT "apporteur_changements_email_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "apporteur_changements_email_apporteur_idx" ON "apporteur_changements_email" ("apporteur_id", "demandee_at");
CREATE INDEX "apporteur_changements_email_ancien_hash_idx" ON "apporteur_changements_email" ("ancien_email_hash");
CREATE INDEX "apporteur_changements_email_nouvel_hash_idx" ON "apporteur_changements_email" ("nouvel_email_hash");

-- Une seule demande À CONFIRMER par apporteur (deux onglets : la seconde est refusée par la base).
CREATE UNIQUE INDEX "apporteur_changements_email_une_ouverte"
  ON "apporteur_changements_email" ("apporteur_id")
  WHERE "statut" = 'a_confirmer';

ALTER TABLE "apporteur_changements_email" ADD CONSTRAINT "apporteur_changements_email_statut" CHECK (
  "statut" IN ('a_confirmer', 'confirmee', 'opposee', 'annulee', 'remplacee', 'expiree', 'abandonnee', 'annulee_retour')
);
ALTER TABLE "apporteur_changements_email" ADD CONSTRAINT "apporteur_changements_email_origine" CHECK (
  "origine" IN ('espace', 'console')
);
-- Une adresse n'est JAMAIS en clair : le FORMAT complet de `encryptPii` v2 (`iv:chiffré:tag` en hexadécimal) est exigé,
-- un simple préfixe laisserait passer « enc:v2:jean@exemple.fr ». ⚠️ L'adresse de la fiche est en `enc:v1` : la
-- copier telle quelle dans l'historique est REFUSÉ ; le code déchiffre puis rechiffre en v2 avec la donnée liée.
-- Une ligne effacée (`efface_at` posé, neutralisation RGPD) a ses deux adresses ET leurs deux empreintes à NULL ;
-- toute autre ligne porte les deux adresses au format v2.
-- `COALESCE(..., false)` : une adresse NULL sans effacement ne passe pas (NULL ~ motif vaut NULL, pas faux).
ALTER TABLE "apporteur_changements_email" ADD CONSTRAINT "apporteur_changements_email_chiffre" CHECK (
  CASE
    WHEN "efface_at" IS NOT NULL THEN
      "ancien_email" IS NULL AND "nouvel_email" IS NULL
      AND "ancien_email_hash" IS NULL AND "nouvel_email_hash" IS NULL
    ELSE
      COALESCE("ancien_email" ~ '^enc:v2:[0-9a-f]{24}:[0-9a-f]+:[0-9a-f]{32}$', false)
      AND COALESCE("nouvel_email" ~ '^enc:v2:[0-9a-f]{24}:[0-9a-f]+:[0-9a-f]{32}$', false)
  END
);

-- Une demande n'est jamais supprimée ni vidée d'un coup : preuve du changement (copie du modèle de l'IBAN).
-- L'effacement RGPD ne supprime rien : il vide les adresses par UPDATE (neutralisation, `efface_at` posé).
CREATE FUNCTION "apporteur_changements_email_refuse_delete"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'apporteur_changements_email : suppression interdite (une demande est une preuve)';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "apporteur_changements_email_no_delete"
  BEFORE DELETE ON "apporteur_changements_email"
  FOR EACH ROW EXECUTE FUNCTION "apporteur_changements_email_refuse_delete"();
CREATE TRIGGER "apporteur_changements_email_no_truncate"
  BEFORE TRUNCATE ON "apporteur_changements_email"
  FOR EACH STATEMENT EXECUTE FUNCTION "apporteur_changements_email_refuse_delete"();
