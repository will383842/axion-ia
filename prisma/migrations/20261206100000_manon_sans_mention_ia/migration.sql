-- [MIGRATION DE DONNÉES] Fiche auteur de Manon : « personnage éditorial fictif », plus de mention « générée par IA ».
-- Décision du propriétaire (04/12/2026) : aucune mention « générée par IA » sur les pages, images et contenus du site.
-- Le profil servi sur /fr/equipe/manon vient de la BASE (author_profiles), pas du code : le seed ne resynchronise
-- ni la bio ni le disclaimer (update sans eux). Cette migration remplace UNIQUEMENT les phrases ci-dessous.
-- Aucun changement de schéma, aucune suppression, aucune ligne créée. IDEMPOTENTE : une fois les phrases
-- remplacées, replace() ne trouve plus rien et l'UPDATE est sans effet. Une bio éditée à la main dans la
-- console est conservée (seules les phrases exactes sont touchées).

-- 1) Bio : la phrase d'ouverture et la phrase du portrait.
UPDATE "author_profiles"
SET "bioMd" = replace(
      replace(
        "bioMd",
        'est la plume IA d''Axion-IA : une assistance d''IA générative, supervisée par l''équipe Axion-IA, sous le nom de laquelle sont signés nos contenus.',
        'est un personnage éditorial fictif d''Axion-IA, sous le nom duquel sont signés nos contenus rédigés avec l''aide de l''IA.'
      ),
      E'Son portrait visuel est une illustration générée par IA. ',
      ''
    )
WHERE "slug" = 'manon'
  AND ("bioMd" LIKE '%est la plume IA d''Axion-IA : une assistance d''IA générative%'
       OR "bioMd" LIKE '%Son portrait visuel est une illustration générée par IA. %');

-- 2) Disclaimer de la persona.
UPDATE "author_profiles"
SET "personaDisclaimer" = replace(
      replace(
        replace(
          "personaDisclaimer",
          'Manon est la plume IA d''Axion-IA, pas une personne de l''équipe.',
          'Manon est un personnage éditorial fictif d''Axion-IA, pas une personne de l''équipe.'
        ),
        ' Son portrait visuel est une illustration générée par IA.',
        ''
      ),
      'sont rédigés avec une IA générative, supervisée par l''équipe Axion-IA.',
      'sont rédigés avec l''aide de l''IA.'
    )
WHERE "slug" = 'manon'
  AND ("personaDisclaimer" LIKE '%Manon est la plume IA d''Axion-IA, pas une personne de l''équipe.%'
       OR "personaDisclaimer" LIKE '%illustration générée par IA%'
       OR "personaDisclaimer" LIKE '%rédigés avec une IA générative, supervisée par l''équipe Axion-IA.%');

-- 3) Texte alternatif du portrait. Deux versions historiques existent en base (mai : « plume éditoriale
-- fictive » ; 08/11 : « plume IA ») : on remplace toute valeur qui porte encore la mention.
-- Anciens textes (pas de rollback, conservés ici) :
--   « Manon — portrait synthétique généré par IA, plume éditoriale fictive d'Axion-IA »
--   « Manon — portrait synthétique généré par IA, plume IA d'Axion-IA »
-- Anciennes phrases de la bio et du disclaimer : voir l'historique git du seed author-profile.ts.
UPDATE "author_profiles"
SET "photoAlt" = 'Manon — portrait du personnage éditorial fictif d''Axion-IA'
WHERE "slug" = 'manon'
  AND "photoAlt" ILIKE '%généré par IA%';
