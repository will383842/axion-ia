-- Seulement sur décision du fondateur, après sauvegarde, et APRÈS avoir retiré le code lecteur
-- (fenêtre app/worker). Les colonnes sont vides tant que L5b n'est pas en ligne ; sinon sauvegarder d'abord.
ALTER TABLE "submission_inbound_replies"
  DROP COLUMN IF EXISTS "corps_chiffre",
  DROP COLUMN IF EXISTS "origine",
  DROP COLUMN IF EXISTS "rattachement",
  DROP COLUMN IF EXISTS "reponse_a_id",
  DROP COLUMN IF EXISTS "in_reply_to",
  DROP COLUMN IF EXISTS "pieces_jointes",
  DROP COLUMN IF EXISTS "notifie_le";
