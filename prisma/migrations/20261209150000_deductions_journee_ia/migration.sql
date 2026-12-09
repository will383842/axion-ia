-- Déduction du prix de la Journée IA sur un devis de projet (CGV art. 47.7), PR D2 (2026-12-09).
-- STRICTEMENT ADDITIF : une table neuve, ses index, ses contraintes et ses clés étrangères.
-- Aucun ALTER d'une table existante, aucun DROP, aucune énumération Postgres, aucun INSERT/UPDATE,
-- aucun rétro-remplissage : les devis déjà émis restent tels quels.
-- Aucun code worker ne lit cette table. L'interrupteur (qualiopi.devis_deduction_journee_ia.actif) est éteint.
-- Retour arrière (JAMAIS exécuté par défaut, la table reste en place) : DROP TABLE "deductions_journee_ia";

-- CreateTable
CREATE TABLE "deductions_journee_ia" (
    "id" UUID NOT NULL,
    "devis_id" UUID NOT NULL,
    "journee_devis_id" UUID NOT NULL,
    "date_journee" DATE,
    "origine_date" VARCHAR(20) NOT NULL, -- garantie | mission | session | saisie
    "date_limite" DATE,
    "montant_propose_cents" INTEGER NOT NULL,
    "montant_retenu_cents" INTEGER NOT NULL,
    "base_mise_en_place_cents" INTEGER NOT NULL,
    "statut" VARCHAR(20) NOT NULL, -- proposee | modifiee | retiree | acquise | remplacee | reprise
    "conditionnelle" BOOLEAN NOT NULL DEFAULT false,
    "motif" TEXT,
    "acquise_le" TIMESTAMPTZ(3),
    "reprise_le" TIMESTAMPTZ(3),
    "reprise_motif" VARCHAR(40), -- avenant | renoncement | remboursement
    "cree_par" VARCHAR(80),
    "archive_le" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "deductions_journee_ia_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "deductions_journee_ia_statut_check"
        CHECK ("statut" IN ('proposee', 'modifiee', 'retiree', 'acquise', 'remplacee', 'reprise')),
    CONSTRAINT "deductions_journee_ia_montant_retenu_positif_check"
        CHECK ("montant_retenu_cents" >= 0),
    CONSTRAINT "deductions_journee_ia_montant_retenu_borne_check"
        CHECK ("montant_retenu_cents" <= "base_mise_en_place_cents")
);

-- CreateIndex
CREATE INDEX "deductions_journee_ia_devis_id_idx" ON "deductions_journee_ia"("devis_id");

-- CreateIndex
CREATE INDEX "deductions_journee_ia_journee_devis_id_idx" ON "deductions_journee_ia"("journee_devis_id");

-- « Une seule fois par journée », tenu PAR LA BASE même si deux signatures arrivent en même temps.
-- Index unique PARTIEL : Prisma ne sait pas l'écrire, il n'est donc pas dans schema.prisma.
CREATE UNIQUE INDEX "deductions_journee_ia_une_acquise_par_journee_key"
    ON "deductions_journee_ia"("journee_devis_id")
    WHERE "statut" = 'acquise' AND "archive_le" IS NULL;

-- AddForeignKey
ALTER TABLE "deductions_journee_ia" ADD CONSTRAINT "deductions_journee_ia_devis_id_fkey" FOREIGN KEY ("devis_id") REFERENCES "devis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deductions_journee_ia" ADD CONSTRAINT "deductions_journee_ia_journee_devis_id_fkey" FOREIGN KEY ("journee_devis_id") REFERENCES "devis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
