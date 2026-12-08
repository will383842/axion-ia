-- L1 (plan F1·F2·F3) : types de collaborateur et adresse de leur hub. ADDITIVE : une table, un index unique,
-- l'amorçage des 6 catégories (INSERT … ON CONFLICT DO NOTHING). Aucune colonne existante touchée, aucune clé
-- étrangère : `team_members.category` reste une chaîne libre. Rien ne lit cette table tant que
-- `equipe.hubs_par_type` est éteint (le worker ne la lit pas).
CREATE TABLE IF NOT EXISTS "team_member_types" (
    "slug" VARCHAR(40) NOT NULL,
    "hub_slug" VARCHAR(60) NOT NULL,
    "libelle_interne" VARCHAR(80) NOT NULL,
    "libelle_public" VARCHAR(80) NOT NULL,
    "titre_hub" VARCHAR(160) NOT NULL,
    "phrase_hub" VARCHAR(240) NOT NULL,
    "faq" JSONB NOT NULL DEFAULT '[]',
    "jeton_couleur" VARCHAR(40) NOT NULL,
    "forme" VARCHAR(20) NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 100,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by_admin_id" UUID,
    CONSTRAINT "team_member_types_pkey" PRIMARY KEY ("slug")
);

CREATE UNIQUE INDEX IF NOT EXISTS "team_member_types_hub_slug_key" ON "team_member_types"("hub_slug");

-- Amorçage : les 6 catégories de TEAM_CATEGORIES. Textes neutres, relus par Williams avant l'allumage de
-- `equipe.hubs_par_type`. `apporteur` porte le hub « mise-en-relation » et les 3 Q/R de la maquette v8.
INSERT INTO "team_member_types"
    ("slug", "hub_slug", "libelle_interne", "libelle_public", "titre_hub", "phrase_hub", "faq", "jeton_couleur", "forme", "ordre")
VALUES
    ('direction', 'direction', 'Direction', 'Direction',
     'La direction d’Axion-IA.com',
     'Les personnes qui dirigent Axion-IA.com.',
     '[]'::jsonb, 'terracotta', 'rond', 10),
    ('apporteur', 'mise-en-relation', 'Apporteur d''affaires', 'Mise en relation',
     'Les collaborateurs d’Axion-IA.com qui vous mettent en relation',
     'Ils vous présentent à Axion-IA.com, qui réalise la mission.',
     '[{"question":"Que fait un collaborateur ?","reponse":"Il vous présente à Axion-IA.com. Nous étudions le besoin et réalisons la mission."},{"question":"Qui réalise la mission ?","reponse":"Les équipes d’Axion-IA.com, qui prennent des tâches en charge."},{"question":"Comment être mis en relation ?","reponse":"Écrivez à un collaborateur, ou réservez un appel avec nous."}]'::jsonb,
     'ochre', 'losange', 20),
    ('developpeur', 'developpement', 'Développeur', 'Développement',
     'Les développeurs d’Axion-IA.com',
     'Les personnes qui développent pour Axion-IA.com.',
     '[]'::jsonb, 'sage', 'triangle', 30),
    ('specialiste_ia', 'specialistes-ia', 'Spécialiste IA', 'Spécialistes IA',
     'Les spécialistes IA d’Axion-IA.com',
     'Les personnes qui accompagnent les entreprises sur l’IA avec Axion-IA.com.',
     '[]'::jsonb, 'plum', 'carre', 40),
    ('partenaire', 'partenaires', 'Partenaire', 'Partenaires',
     'Les partenaires d’Axion-IA.com',
     'Les personnes et entreprises qui travaillent avec Axion-IA.com.',
     '[]'::jsonb, 'mocha', 'hexagone', 50),
    ('autres', 'autres', 'Autre', 'Autres',
     'Les autres collaborateurs d’Axion-IA.com',
     'Les personnes qui contribuent à Axion-IA.com.',
     '[]'::jsonb, 'mocha', 'rond', 60)
ON CONFLICT ("slug") DO NOTHING;
