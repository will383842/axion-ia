-- COMPORTEMENT du changement d'adresse e-mail des apporteurs (migration 20261212090000_apporteur_changement_email, lot 1).
-- Lance par ci.yml : psql -v ON_ERROR_STOP=1 -f tests/sql/apporteur-changement-email-comportement.sql
-- Chaque cas vit dans SA transaction ANNULEE. Une attente decue remonte (AXT99), psql s arrete, Gate D rougit.
-- Les valeurs chiffrees sont FICTIVES (forme `enc:v2:`). Les adresses en clair sont fictives et servent a prouver qu'elles sont REFUSEES.
\set QUIET on

-- a. Une seule demande A CONFIRMER par apporteur ; une demande close n'empeche pas la suivante.
BEGIN;
DO $$
DECLARE
  ap uuid := gen_random_uuid();
  ap2 uuid := gen_random_uuid();
  chiffre text := 'enc:v2:' || repeat('a', 24) || ':' || repeat('b', 40) || ':' || repeat('c', 32);
BEGIN
  INSERT INTO apporteur_changements_email (id, apporteur_id, origine, ancien_email, nouvel_email, ancien_masque, nouveau_masque)
  VALUES (gen_random_uuid(), ap, 'espace', chiffre, chiffre, 'a***@x.fr', 'n***@x.fr');
  BEGIN
    INSERT INTO apporteur_changements_email (id, apporteur_id, origine, ancien_email, nouvel_email, ancien_masque, nouveau_masque)
    VALUES (gen_random_uuid(), ap, 'espace', chiffre, chiffre, 'a***@x.fr', 'n***@x.fr');
    RAISE EXCEPTION 'AXT99 deuxieme demande a confirmer acceptee';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  -- expiree puis a_confirmer : accepte.
  INSERT INTO apporteur_changements_email (id, apporteur_id, statut, origine, ancien_email, nouvel_email, ancien_masque, nouveau_masque, expiree_at)
  VALUES (gen_random_uuid(), ap2, 'expiree', 'espace', chiffre, chiffre, 'a***@x.fr', 'n***@x.fr', now());
  INSERT INTO apporteur_changements_email (id, apporteur_id, origine, ancien_email, nouvel_email, ancien_masque, nouveau_masque)
  VALUES (gen_random_uuid(), ap2, 'espace', chiffre, chiffre, 'a***@x.fr', 'n***@x.fr');
  -- un autre apporteur n'est pas gene.
  INSERT INTO apporteur_changements_email (id, apporteur_id, origine, ancien_email, nouvel_email, ancien_masque, nouveau_masque)
  VALUES (gen_random_uuid(), gen_random_uuid(), 'espace', chiffre, chiffre, 'a***@x.fr', 'n***@x.fr');
END $$;
ROLLBACK;

-- b. Une adresse n'est JAMAIS en clair : ni en clair, ni en v1, ni sous un simple prefixe v2, ni NULL sans effacement.
BEGIN;
DO $$
DECLARE
  chiffre text := 'enc:v2:' || repeat('a', 24) || ':' || repeat('b', 40) || ':' || repeat('c', 32);
  mauvais text;
  cote text;
BEGIN
  FOREACH cote IN ARRAY ARRAY['ancien', 'nouvel'] LOOP
    FOR mauvais IN SELECT unnest(ARRAY['jean@x.fr', 'enc:v1:' || repeat('a', 24) || ':' || repeat('b', 40) || ':' || repeat('c', 32), 'enc:v2:jean@x.fr', '', NULL]) LOOP
      BEGIN
        INSERT INTO apporteur_changements_email (id, apporteur_id, origine, ancien_email, nouvel_email, ancien_masque, nouveau_masque)
        VALUES (gen_random_uuid(), gen_random_uuid(), 'espace',
                CASE WHEN cote = 'ancien' THEN mauvais ELSE chiffre END,
                CASE WHEN cote = 'nouvel' THEN mauvais ELSE chiffre END, 'a***@x.fr', 'n***@x.fr');
        RAISE EXCEPTION 'AXT99 adresse % refusee attendue : %', cote, coalesce(mauvais, 'NULL');
      EXCEPTION WHEN check_violation THEN NULL;
      END;
    END LOOP;
  END LOOP;
END $$;
ROLLBACK;

-- c. Une ligne effacee : adresses ET empreintes a NULL (accepte) ; tout reste (adresse en clair, chiffree ou empreinte) refuse.
BEGIN;
DO $$
DECLARE
  chiffre text := 'enc:v2:' || repeat('a', 24) || ':' || repeat('b', 40) || ':' || repeat('c', 32);
  h text := repeat('d', 64);
  cas int;
BEGIN
  INSERT INTO apporteur_changements_email (id, apporteur_id, origine, ancien_masque, nouveau_masque, efface_at)
  VALUES (gen_random_uuid(), gen_random_uuid(), 'espace', '[efface]', '[efface]', now());
  FOR cas IN 1..4 LOOP
    BEGIN
      INSERT INTO apporteur_changements_email (id, apporteur_id, origine, ancien_email, nouvel_email, ancien_email_hash, nouvel_email_hash, ancien_masque, nouveau_masque, efface_at)
      VALUES (gen_random_uuid(), gen_random_uuid(), 'espace',
              CASE cas WHEN 1 THEN 'jean@x.fr' WHEN 2 THEN chiffre END,
              CASE cas WHEN 3 THEN chiffre END,
              CASE cas WHEN 4 THEN h END, NULL, '[efface]', '[efface]', now());
      RAISE EXCEPTION 'AXT99 ligne effacee non videe acceptee (cas %)', cas;
    EXCEPTION WHEN check_violation THEN NULL;
    END;
  END LOOP;
END $$;
ROLLBACK;

-- d. Statut inconnu ou origine autre : refuses.
BEGIN;
DO $$
DECLARE
  chiffre text := 'enc:v2:' || repeat('a', 24) || ':' || repeat('b', 40) || ':' || repeat('c', 32);
BEGIN
  BEGIN
    INSERT INTO apporteur_changements_email (id, apporteur_id, statut, origine, ancien_email, nouvel_email, ancien_masque, nouveau_masque)
    VALUES (gen_random_uuid(), gen_random_uuid(), 'validee', 'espace', chiffre, chiffre, 'a***@x.fr', 'n***@x.fr');
    RAISE EXCEPTION 'AXT99 statut inconnu accepte';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO apporteur_changements_email (id, apporteur_id, origine, ancien_email, nouvel_email, ancien_masque, nouveau_masque)
    VALUES (gen_random_uuid(), gen_random_uuid(), 'api', chiffre, chiffre, 'a***@x.fr', 'n***@x.fr');
    RAISE EXCEPTION 'AXT99 origine inconnue acceptee';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  -- les huit statuts du plan passent.
  INSERT INTO apporteur_changements_email (id, apporteur_id, statut, origine, ancien_email, nouvel_email, ancien_masque, nouveau_masque)
  SELECT gen_random_uuid(), gen_random_uuid(), s, 'console', chiffre, chiffre, 'a***@x.fr', 'n***@x.fr'
    FROM unnest(ARRAY['a_confirmer','confirmee','opposee','annulee','remplacee','expiree','abandonnee','annulee_retour']) AS s;
END $$;
ROLLBACK;

-- e. Ni DELETE ni TRUNCATE : une ligne est une preuve.
BEGIN;
DO $$
DECLARE
  chiffre text := 'enc:v2:' || repeat('a', 24) || ':' || repeat('b', 40) || ':' || repeat('c', 32);
  d uuid := gen_random_uuid();
BEGIN
  INSERT INTO apporteur_changements_email (id, apporteur_id, origine, ancien_email, nouvel_email, ancien_masque, nouveau_masque)
  VALUES (d, gen_random_uuid(), 'espace', chiffre, chiffre, 'a***@x.fr', 'n***@x.fr');
  BEGIN
    DELETE FROM apporteur_changements_email WHERE id = d;
    RAISE EXCEPTION 'AXT99 DELETE accepte';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE 'AXT99%' THEN RAISE; END IF;
  END;
  BEGIN
    TRUNCATE apporteur_changements_email;
    RAISE EXCEPTION 'AXT99 TRUNCATE accepte';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE 'AXT99%' THEN RAISE; END IF;
  END;
  IF (SELECT count(*) FROM apporteur_changements_email WHERE id = d) <> 1 THEN
    RAISE EXCEPTION 'AXT99 la ligne a disparu';
  END IF;
END $$;
ROLLBACK;

-- f. La neutralisation RGPD (UPDATE qui vide les adresses et pose efface_at) est acceptee ; la ligne reste.
BEGIN;
DO $$
DECLARE
  chiffre text := 'enc:v2:' || repeat('a', 24) || ':' || repeat('b', 40) || ':' || repeat('c', 32);
  h text := repeat('d', 64);
  d uuid := gen_random_uuid();
BEGIN
  INSERT INTO apporteur_changements_email (id, apporteur_id, statut, origine, ancien_email, nouvel_email, ancien_email_hash, nouvel_email_hash, ancien_masque, nouveau_masque, confirmee_at)
  VALUES (d, gen_random_uuid(), 'confirmee', 'espace', chiffre, chiffre, h, h, 'a***@x.fr', 'n***@x.fr', now());
  UPDATE apporteur_changements_email
     SET ancien_email = NULL, nouvel_email = NULL, ancien_email_hash = NULL, nouvel_email_hash = NULL,
         ancien_masque = '[efface]', nouveau_masque = '[efface]', efface_at = now()
   WHERE id = d;
  IF (SELECT efface_at IS NULL OR ancien_email IS NOT NULL FROM apporteur_changements_email WHERE id = d) THEN
    RAISE EXCEPTION 'AXT99 neutralisation non appliquee';
  END IF;
  -- Une neutralisation PARTIELLE (efface_at pose, adresse gardee) est refusee.
  BEGIN
    UPDATE apporteur_changements_email SET nouvel_email = chiffre WHERE id = d;
    RAISE EXCEPTION 'AXT99 adresse remise sur une ligne effacee';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;
ROLLBACK;
