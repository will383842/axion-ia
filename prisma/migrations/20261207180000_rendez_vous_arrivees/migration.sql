-- C7a : page et canal d'arrivée d'un rendez-vous. Additive : une table, un index unique.
CREATE TABLE IF NOT EXISTS "rendez_vous_arrivees" (
    "id" TEXT NOT NULL,
    "event_uri" VARCHAR(255) NOT NULL,
    "page_arrivee" VARCHAR(300),
    "canal_arrivee" VARCHAR(20),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "rendez_vous_arrivees_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "rendez_vous_arrivees_event_uri_key" ON "rendez_vous_arrivees"("event_uri");
