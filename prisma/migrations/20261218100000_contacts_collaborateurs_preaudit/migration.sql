-- Parcours client V8 : les collaborateurs déclarés au questionnaire pré-audit deviennent des personnes de la fiche.
-- UNE migration, ADDITIVE : deux colonnes nullables sur client_contacts, une clé étrangère SET NULL, un index.
-- Aucune énumération Postgres (l'origine reste « mention »), aucune donnée touchée, aucune suppression.
-- Fenêtre app/worker : tant que la colonne manque, l'ancien code ne la lit ni ne l'écrit ; une fois posée, elle est nullable.
ALTER TABLE "client_contacts" ADD COLUMN IF NOT EXISTS "preaudit_questionnaire_id" UUID;
ALTER TABLE "client_contacts" ADD COLUMN IF NOT EXISTS "preaudit_membre_empreinte" VARCHAR(64);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'client_contacts_preaudit_questionnaire_id_fkey'
  ) THEN
    ALTER TABLE "client_contacts"
      ADD CONSTRAINT "client_contacts_preaudit_questionnaire_id_fkey"
      FOREIGN KEY ("preaudit_questionnaire_id") REFERENCES "questionnaires_avant_audit"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "client_contacts_preaudit_idx"
  ON "client_contacts"("preaudit_questionnaire_id", "preaudit_membre_empreinte");
