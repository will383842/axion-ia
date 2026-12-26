-- E-mails écrits à la main : un e-mail peut être rattaché à un PROJET du client, et garder l'ORIGINE
-- de l'adresse (information due à la personne quand l'adresse ne vient pas d'elle).
--
-- ADDITIF UNIQUEMENT : deux colonnes nullables sans valeur par défaut (aucune réécriture de table),
-- deux contraintes, un index. Aucune valeur d'énumération. Aucune ligne existante n'est touchée.
-- Fenêtre app/worker : un code qui ignore ces colonnes continue de lire et d'écrire la table.
-- Même forme que `documents_projet` : clé composée (projet_id, client_id) → projets(id, client_id),
-- donc un e-mail ne peut pas viser le projet d'un AUTRE client. RESTRICT : rien ne disparaît en cascade.
-- ON UPDATE CASCADE : une fusion de fiches qui déplace le projet emmène le `client_id` de ses e-mails.

ALTER TABLE "emails_manuels" ADD COLUMN "projet_id" UUID;
ALTER TABLE "emails_manuels" ADD COLUMN "origine_adresse" VARCHAR(200);

-- Un projet n'a de sens qu'avec son client (MATCH SIMPLE ignorerait la clé si client_id était NULL).
ALTER TABLE "emails_manuels" ADD CONSTRAINT "emails_manuels_projet_a_un_client"
  CHECK ("projet_id" IS NULL OR "client_id" IS NOT NULL);

ALTER TABLE "emails_manuels" ADD CONSTRAINT "emails_manuels_projet_meme_client"
  FOREIGN KEY ("projet_id", "client_id") REFERENCES "projets"("id", "client_id")
  ON DELETE RESTRICT ON UPDATE CASCADE DEFERRABLE INITIALLY IMMEDIATE;

CREATE INDEX "emails_manuels_projet_idx" ON "emails_manuels"("projet_id", "cree_le" DESC);
