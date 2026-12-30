-- État « répondu » d'un message d'apporteur (console). Additive : deux colonnes facultatives sans
-- valeur par défaut. Aucune ligne existante n'est lue, remplie ni effacée ; NULL = pas encore répondu.
-- Compatible avec l'ancien worker, qui n'écrit pas ces colonnes.
ALTER TABLE "apporteur_messages_recus" ADD COLUMN IF NOT EXISTS "traite_at" TIMESTAMPTZ(3);
ALTER TABLE "apporteur_messages_recus" ADD COLUMN IF NOT EXISTS "traite_par" UUID;
