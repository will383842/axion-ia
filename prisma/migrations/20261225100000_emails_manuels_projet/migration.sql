-- Parcours E1 : « Envoyer un e-mail » depuis la console. Un e-mail peut être rattaché à un PROJET du client.
--
-- ADDITIF UNIQUEMENT : une colonne nullable, une contrainte, un index. Aucune valeur d'énumération
-- (statut et entite_type restent du texte). Aucune ligne existante n'est touchée : `projet_id` vaut NULL.
-- Fenêtre app/worker : le worker n'a pas besoin de cette colonne pour envoyer ; l'application qui la lit
-- est celle qui l'écrit. Un ancien worker ignore simplement la colonne.
-- Même forme que `documents_projet` : clé composée (projet_id, client_id) → projets(id, client_id),
-- donc un e-mail ne peut pas viser le projet d'un AUTRE client. RESTRICT : rien ne disparaît en cascade.

ALTER TABLE "emails_manuels" ADD COLUMN "projet_id" UUID;

-- Un projet n'a de sens qu'avec son client (MATCH SIMPLE ignorerait la clé si client_id était NULL).
ALTER TABLE "emails_manuels" ADD CONSTRAINT "emails_manuels_projet_a_un_client"
  CHECK ("projet_id" IS NULL OR "client_id" IS NOT NULL);

ALTER TABLE "emails_manuels" ADD CONSTRAINT "emails_manuels_projet_meme_client"
  FOREIGN KEY ("projet_id", "client_id") REFERENCES "projets"("id", "client_id")
  ON DELETE RESTRICT ON UPDATE CASCADE DEFERRABLE INITIALLY IMMEDIATE;

CREATE INDEX "emails_manuels_projet_idx" ON "emails_manuels"("projet_id", "cree_le" DESC);
