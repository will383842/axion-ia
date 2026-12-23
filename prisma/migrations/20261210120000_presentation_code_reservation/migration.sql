-- Lien de réservation personnel d'une déclaration : code court (Crockford, 8 signes) sur la présentation.
-- Colonne NULLABLE sans valeur par défaut (aucune réécriture de table) et index unique (plusieurs NULL permis).
-- Le code est posé seulement quand APPORTEURS_LIEN_RESERVATION_ENABLED vaut "true" ; le code neuf tolère la
-- colonne absente (P2022) pendant la fenêtre app/worker.
-- Ajout seul : aucun DROP.
ALTER TABLE "presentations_entreprise" ADD COLUMN "code_reservation" VARCHAR(12);

CREATE UNIQUE INDEX "presentations_entreprise_code_reservation_key" ON "presentations_entreprise"("code_reservation");
