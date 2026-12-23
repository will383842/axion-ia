-- Demande saisie dans le formulaire de rendez-vous (entreprise, « un mot », porte). Additive : une table, un index unique.
-- Aucune ligne existante n'est lue ni modifiée ; aucune clé étrangère (fenêtre app/worker, sur le modèle de rendez_vous_arrivees).
-- entreprise_chiffree et un_mot_chiffre sont chiffrés par l'application (chiffrer-parole) : jamais de clair attendu en production.
CREATE TABLE IF NOT EXISTS "rendez_vous_demandes" (
    "id" TEXT NOT NULL,
    "event_uri" VARCHAR(255) NOT NULL,
    "entreprise_chiffree" TEXT,
    "un_mot_chiffre" TEXT,
    "porte" VARCHAR(24),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "rendez_vous_demandes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "rendez_vous_demandes_event_uri_key" ON "rendez_vous_demandes"("event_uri");
