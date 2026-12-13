-- Déclaration d'entreprise (décision de Will, 09/12/2026) : prénom ET nom de famille de la personne
-- rencontrée, et ADRESSE de l'établissement, deviennent obligatoires. Table NEUVE, sans clé étrangère
-- déclarée : `presentations_entreprise` n'est pas touchée (son code est lu sans `select` en plusieurs
-- endroits ; une colonne neuve ferait planter l'app ou le worker avant la migration — fenêtre app/worker).
-- Une présentation sans ligne est d'avant : elle garde son `personne_nom` d'origine, jamais découpé.
-- Prénom, nom de famille et adresse sont CHIFFRÉS (même clé que les autres colonnes de personnes du domaine).
-- Ajout seul : aucun DROP, aucune modification de table existante.
CREATE TABLE "presentation_coordonnees" (
    "presentation_id" UUID NOT NULL,
    "personne_prenom" TEXT,
    "personne_nom_famille" TEXT,
    "adresse" TEXT,
    "adresse_origine" VARCHAR(10),
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "maj_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "presentation_coordonnees_pkey" PRIMARY KEY ("presentation_id")
);
