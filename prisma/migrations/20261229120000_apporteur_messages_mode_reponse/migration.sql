-- Comment un message d'apporteur a reçu sa réponse (« e-mail », « telephone » ou
-- « sans_reponse_a_donner »). Additive : une colonne facultative sans valeur par défaut. Aucune ligne
-- existante n'est lue, remplie ni effacée ; NULL = le moyen n'est pas noté. Compatible avec l'ancien
-- worker et l'ancienne application, qui n'écrivent pas cette colonne.
ALTER TABLE "apporteur_messages_recus" ADD COLUMN IF NOT EXISTS "traite_mode" VARCHAR(30);
