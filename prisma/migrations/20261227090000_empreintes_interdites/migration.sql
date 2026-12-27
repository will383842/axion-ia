-- F14 lot B : empreintes des personnes effacées, lues par le seul bouton « Écrire un e-mail ».
-- ADDITIVE : une table neuve, rien d'existant touché ; l'ancien code l'ignore.
CREATE TABLE "empreintes_interdites" (
    "id" UUID NOT NULL,
    "empreinte" VARCHAR(64) NOT NULL,
    "nature" VARCHAR(16) NOT NULL,
    "origine" VARCHAR(40) NOT NULL,
    "cible_id" VARCHAR(64) NOT NULL,
    "complete" BOOLEAN NOT NULL DEFAULT true,
    "cree_le" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "levee_le" TIMESTAMPTZ(6),

    CONSTRAINT "empreintes_interdites_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "empreintes_interdites_empreinte_origine_cible_id_key"
    ON "empreintes_interdites"("empreinte", "origine", "cible_id");
