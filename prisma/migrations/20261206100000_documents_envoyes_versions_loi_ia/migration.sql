-- Documents envoyés aux apporteurs : versions de la fiche Loi IA, et ce qui a été remis à chaque apporteur.
-- Migration STRICTEMENT ADDITIVE : deux tables NEUVES. Aucune table existante n'est touchée (ni DROP, ni RENAME, ni
-- colonne, ni énumération, ni suppression de données). Les CHECK des tables `documents_annexes_versions` et
-- `apporteur_documents_remis` ne sont pas modifiés : ils restent figés sur les trois identifiants d'origine.
-- Fenêtre app/worker : l'ancien code ignore ces tables (la fiche Loi IA reste à sa clé fixe, toujours réécrite) ;
-- le nouveau code tolère leur absence (table absente : retour à la clé fixe, aucune écriture).

-- ── A. Les versions d'un document (une ligne par fichier déposé, clé de stockage immuable) ────────────────────────
CREATE TABLE "documents_envoyes_versions" (
  "id" UUID NOT NULL,
  "document_id" VARCHAR(40) NOT NULL,
  "sha256" CHAR(64) NOT NULL,
  "cle_r2" VARCHAR(300) NOT NULL,
  "taille" INTEGER NOT NULL,
  "depose_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "depose_par" VARCHAR(64),
  "retiree_at" TIMESTAMPTZ(3),
  CONSTRAINT "documents_envoyes_versions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "documents_envoyes_versions_cle_r2_key" ON "documents_envoyes_versions" ("cle_r2");
CREATE UNIQUE INDEX "documents_envoyes_versions_document_id_sha256_key" ON "documents_envoyes_versions" ("document_id", "sha256");
CREATE INDEX "documents_envoyes_versions_document_id_depose_at_idx" ON "documents_envoyes_versions" ("document_id", "depose_at");

ALTER TABLE "documents_envoyes_versions" ADD CONSTRAINT "documents_envoyes_versions_document" CHECK (
  "document_id" ~ '^[a-z][a-z0-9-]{0,39}$'
);
ALTER TABLE "documents_envoyes_versions" ADD CONSTRAINT "documents_envoyes_versions_sha256" CHECK (
  "sha256" ~ '^[0-9a-f]{64}$'
);

-- ── B. Ce qui a été REMIS à un apporteur (ajout seul) ──────────────────────────────────────────────────────────────
CREATE TABLE "documents_envoyes_remis" (
  "id" UUID NOT NULL,
  "apporteur_id" UUID NOT NULL,
  "document_id" VARCHAR(40) NOT NULL,
  "version_sha256" CHAR(64) NOT NULL,
  "cle_r2" VARCHAR(300) NOT NULL,
  "contexte" VARCHAR(30) NOT NULL,
  "email_job_id" VARCHAR(120),
  "remis_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "documents_envoyes_remis_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "documents_envoyes_remis_apporteur_document_version_contexte_key"
  ON "documents_envoyes_remis" ("apporteur_id", "document_id", "version_sha256", "contexte", "email_job_id");
CREATE INDEX "documents_envoyes_remis_apporteur_id_remis_at_idx" ON "documents_envoyes_remis" ("apporteur_id", "remis_at");
CREATE INDEX "documents_envoyes_remis_document_id_version_sha256_idx" ON "documents_envoyes_remis" ("document_id", "version_sha256");

ALTER TABLE "documents_envoyes_remis" ADD CONSTRAINT "documents_envoyes_remis_document" CHECK (
  "document_id" ~ '^[a-z][a-z0-9-]{0,39}$'
);
ALTER TABLE "documents_envoyes_remis" ADD CONSTRAINT "documents_envoyes_remis_contexte" CHECK (
  "contexte" IN ('contrat_signe', 'renvoi_contrat', 'lien_dossier')
);
ALTER TABLE "documents_envoyes_remis" ADD CONSTRAINT "documents_envoyes_remis_sha256" CHECK (
  "version_sha256" ~ '^[0-9a-f]{64}$'
);

-- ── C. Déclencheurs : ni DELETE ni TRUNCATE ; UPDATE restreint (mêmes garanties que les tables d'origine) ─────────
CREATE FUNCTION "documents_envoyes_versions_refuse_delete"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'documents_envoyes_versions : suppression interdite (une version déposée est une preuve)';
END;
$$ LANGUAGE plpgsql;

-- Seule `retiree_at` peut changer, et seulement de NULL à une date.
CREATE FUNCTION "documents_envoyes_versions_garde_update"() RETURNS trigger AS $$
BEGIN
  IF NEW."id" IS DISTINCT FROM OLD."id"
     OR NEW."document_id" IS DISTINCT FROM OLD."document_id"
     OR NEW."sha256" IS DISTINCT FROM OLD."sha256"
     OR NEW."cle_r2" IS DISTINCT FROM OLD."cle_r2"
     OR NEW."taille" IS DISTINCT FROM OLD."taille"
     OR NEW."depose_at" IS DISTINCT FROM OLD."depose_at"
     OR NEW."depose_par" IS DISTINCT FROM OLD."depose_par" THEN
    RAISE EXCEPTION 'documents_envoyes_versions : ajout seul, seule la date de retrait peut être posée';
  END IF;
  IF OLD."retiree_at" IS NOT NULL AND NEW."retiree_at" IS DISTINCT FROM OLD."retiree_at" THEN
    RAISE EXCEPTION 'documents_envoyes_versions : la date de retrait posée ne change plus';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "documents_envoyes_versions_no_delete"
  BEFORE DELETE ON "documents_envoyes_versions"
  FOR EACH ROW EXECUTE FUNCTION "documents_envoyes_versions_refuse_delete"();
CREATE TRIGGER "documents_envoyes_versions_no_truncate"
  BEFORE TRUNCATE ON "documents_envoyes_versions"
  FOR EACH STATEMENT EXECUTE FUNCTION "documents_envoyes_versions_refuse_delete"();
CREATE TRIGGER "documents_envoyes_versions_garde"
  BEFORE UPDATE ON "documents_envoyes_versions"
  FOR EACH ROW EXECUTE FUNCTION "documents_envoyes_versions_garde_update"();

CREATE FUNCTION "documents_envoyes_remis_refuse_delete"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'documents_envoyes_remis : suppression interdite (ce qui a été remis est une preuve)';
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "documents_envoyes_remis_garde_update"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'documents_envoyes_remis : ajout seul, aucune ligne ne change';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "documents_envoyes_remis_no_delete"
  BEFORE DELETE ON "documents_envoyes_remis"
  FOR EACH ROW EXECUTE FUNCTION "documents_envoyes_remis_refuse_delete"();
CREATE TRIGGER "documents_envoyes_remis_no_truncate"
  BEFORE TRUNCATE ON "documents_envoyes_remis"
  FOR EACH STATEMENT EXECUTE FUNCTION "documents_envoyes_remis_refuse_delete"();
CREATE TRIGGER "documents_envoyes_remis_garde"
  BEFORE UPDATE ON "documents_envoyes_remis"
  FOR EACH ROW EXECUTE FUNCTION "documents_envoyes_remis_garde_update"();
