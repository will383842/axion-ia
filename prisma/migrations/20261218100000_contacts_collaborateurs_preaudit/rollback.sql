-- Retour arrière de « contacts_collaborateurs_preaudit » : retire l'index, la clé étrangère et les deux colonnes.
-- Ne supprime AUCUNE personne : seule la provenance (questionnaire, empreinte du code) est perdue.
-- Corriger vers l'avant de préférence ; seulement sur décision du fondateur, après sauvegarde.
-- ⚠️ Après ce retour, l'effacement d'un collaborateur par son code ne retrouve plus ses personnes de la fiche.
BEGIN;
DROP INDEX IF EXISTS "client_contacts_preaudit_idx";
ALTER TABLE "client_contacts" DROP CONSTRAINT IF EXISTS "client_contacts_preaudit_questionnaire_id_fkey";
ALTER TABLE "client_contacts" DROP COLUMN IF EXISTS "preaudit_questionnaire_id";
ALTER TABLE "client_contacts" DROP COLUMN IF EXISTS "preaudit_membre_empreinte";
COMMIT;
