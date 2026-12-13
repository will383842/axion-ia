-- Chantier « Avis », lot L0 : socle de données. Migration STRICTEMENT ADDITIVE.
--   * aucune valeur d'énumération ajoutée, rien de supprimé ni renommé ;
--   * toute colonne ajoutée à une table existante est nullable ou porte un DEFAULT ;
--   * l'ancienne app (qui ignore ces colonnes) continue de lire et d'écrire customer_reviews.
--
-- RETOUR ARRIÈRE : la migration reste en place (additive) ; on revient en arrière par le code seul.
-- Si un retrait des objets était un jour exigé (jamais automatique, jamais par Prisma) :
--   ALTER TABLE "customer_reviews" DROP CONSTRAINT "customer_reviews_invitation_id_fkey";
--   DROP TABLE "collaborator_reviews"; DROP TABLE "review_invitations";
--   puis ALTER TABLE "customer_reviews" DROP COLUMN … pour les colonnes listées en A ci-dessous.

-- ---------------------------------------------------------------------------
-- C. review_invitations (créée d'abord : référencée par les deux tables d'avis)
-- ---------------------------------------------------------------------------
CREATE TABLE "review_invitations" (
    "id" UUID NOT NULL,
    "public" VARCHAR(20) NOT NULL,
    "role" VARCHAR(30),
    "motif" VARCHAR(30) NOT NULL,
    "entite_type" VARCHAR(40),
    "entite_id" UUID,
    "offre" VARCHAR(40),
    "email_enc" TEXT NOT NULL,
    "email_hash" VARCHAR(64) NOT NULL,
    "prenom_enc" TEXT,
    "entreprise" VARCHAR(200),
    "date_experience" DATE,
    "cree_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "envoyee_at" TIMESTAMP(3),
    "relance_at" TIMESTAMP(3),
    "relance_count" INTEGER NOT NULL DEFAULT 0,
    "utilisee_at" TIMESTAMP(3),
    "expire_at" TIMESTAMP(3) NOT NULL,
    "revoquee_at" TIMESTAMP(3),
    "revocation_motif" VARCHAR(40),
    "cree_par" VARCHAR(120),

    CONSTRAINT "review_invitations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "review_invitations_public_check" CHECK ("public" IN ('client', 'collaborateur')),
    CONSTRAINT "review_invitations_motif_check" CHECK ("motif" IN ('contresignature', 'prestation_livree', 'manuel')),
    CONSTRAINT "review_invitations_offre_check" CHECK ("offre" IS NULL OR "offre" IN ('journee_ia', 'transformation', 'formation', 'audit', 'implementation', 'un_a_un', 'site_web')),
    CONSTRAINT "review_invitations_relance_check" CHECK ("relance_count" >= 0),
    CONSTRAINT "review_invitations_revocation_motif_check" CHECK ("revocation_motif" IS NULL OR "revocation_motif" IN ('remise_temoignage', 'client_refuse', 'litige', 'autre'))
);

-- Idempotence : une seule invitation par (public, motif, contrat ou devis).
CREATE UNIQUE INDEX "review_invitations_public_motif_entite_key" ON "review_invitations"("public", "motif", "entite_type", "entite_id");
CREATE INDEX "review_invitations_email_hash_idx" ON "review_invitations"("email_hash");
-- M08 : règle « une demande par adresse sur 90 jours ».
CREATE INDEX "review_invitations_email_hash_cree_at_idx" ON "review_invitations"("email_hash", "cree_at");
CREATE INDEX "review_invitations_balayage_idx" ON "review_invitations"("public", "utilisee_at", "revoquee_at", "expire_at");

-- ---------------------------------------------------------------------------
-- B. collaborator_reviews (strictement séparée de customer_reviews)
-- ---------------------------------------------------------------------------
CREATE TABLE "collaborator_reviews" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(200) NOT NULL,
    "auteur_prenom" VARCHAR(80) NOT NULL,
    "auteur_initiale" VARCHAR(4) NOT NULL,
    "role" VARCHAR(30) NOT NULL,
    "ville_nom" VARCHAR(120),
    "collaborateur_depuis" DATE,
    "note" INTEGER NOT NULL,
    "titre" VARCHAR(160),
    "commentaire" TEXT NOT NULL,
    "photo_storage_path" VARCHAR(512),
    "photo_url" VARCHAR(512),
    "photo_alt" VARCHAR(255),
    "reponse" TEXT,
    "repondu_at" TIMESTAMP(3),
    "repondu_par" VARCHAR(120),
    "status" "CustomerReviewStatus" NOT NULL DEFAULT 'pending',
    "modere_par" VARCHAR(120),
    "modere_at" TIMESTAMP(3),
    "motif_refus" VARCHAR(40),
    "motif_refus_notifie_at" TIMESTAMP(3),
    "premiere_publication_at" TIMESTAMP(3),
    "published_at" TIMESTAMP(3),
    "invitation_id" UUID NOT NULL,
    "contact_email_enc" TEXT,
    "consent_version" VARCHAR(60),
    "ip_hash" VARCHAR(64),
    "entite_type" VARCHAR(40),
    "entite_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "collaborator_reviews_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "collaborator_reviews_role_check" CHECK ("role" IN ('apporteur', 'formateur')),
    CONSTRAINT "collaborator_reviews_note_check" CHECK ("note" BETWEEN 1 AND 5)
);

CREATE UNIQUE INDEX "collaborator_reviews_slug_key" ON "collaborator_reviews"("slug");
CREATE UNIQUE INDEX "collaborator_reviews_invitation_id_key" ON "collaborator_reviews"("invitation_id");
CREATE INDEX "collaborator_reviews_status_premiere_publication_at_idx" ON "collaborator_reviews"("status", "premiere_publication_at" DESC);
CREATE INDEX "collaborator_reviews_role_status_idx" ON "collaborator_reviews"("role", "status");

ALTER TABLE "collaborator_reviews" ADD CONSTRAINT "collaborator_reviews_invitation_id_fkey"
    FOREIGN KEY ("invitation_id") REFERENCES "review_invitations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- A. customer_reviews : colonnes ajoutées (toutes nullables ou avec DEFAULT)
-- ---------------------------------------------------------------------------
ALTER TABLE "customer_reviews"
    ADD COLUMN "offre" VARCHAR(40),
    ADD COLUMN "date_experience" DATE,
    ADD COLUMN "origine" VARCHAR(20) NOT NULL DEFAULT 'spontane',
    ADD COLUMN "invitation_id" UUID,
    ADD COLUMN "entreprise_affichee" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "motif_refus" VARCHAR(40),
    ADD COLUMN "motif_refus_notifie_at" TIMESTAMP(3),
    ADD COLUMN "premiere_publication_at" TIMESTAMP(3),
    ADD COLUMN "author_role" VARCHAR(80),
    ADD COLUMN "company_size" VARCHAR(20);

ALTER TABLE "customer_reviews" ADD CONSTRAINT "customer_reviews_offre_check"
    CHECK ("offre" IS NULL OR "offre" IN ('journee_ia', 'transformation', 'formation', 'audit', 'implementation', 'un_a_un', 'site_web'));
ALTER TABLE "customer_reviews" ADD CONSTRAINT "customer_reviews_origine_check"
    CHECK ("origine" IN ('spontane', 'invitation'));
ALTER TABLE "customer_reviews" ADD CONSTRAINT "customer_reviews_company_size_check"
    CHECK ("company_size" IS NULL OR "company_size" IN ('1_9', '10_49', '50_249', '250_plus'));
ALTER TABLE "customer_reviews" ADD CONSTRAINT "customer_reviews_invitation_id_fkey"
    FOREIGN KEY ("invitation_id") REFERENCES "review_invitations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "customer_reviews_invitation_id_key" ON "customer_reviews"("invitation_id");
CREATE INDEX "customer_reviews_offre_idx" ON "customer_reviews"("offre");

-- Remplissage : l'offre se déduit de l'ancienne gamme (service_line reste écrit et lu par l'ancienne app).
UPDATE "customer_reviews" SET "offre" = CASE "service_line"::text
    WHEN 'audits' THEN 'audit'
    WHEN 'interventions_formations' THEN 'formation'
    WHEN 'implementations' THEN 'implementation'
    WHEN 'un_a_un' THEN 'un_a_un'
    WHEN 'sites_web_augmentes' THEN 'site_web'
    ELSE NULL END
WHERE "offre" IS NULL AND "service_line" IS NOT NULL;

-- Première publication : posée une fois pour les avis déjà publiés, puis jamais réécrite.
UPDATE "customer_reviews" SET "premiere_publication_at" = "published_at"
WHERE "premiere_publication_at" IS NULL AND "published_at" IS NOT NULL;
