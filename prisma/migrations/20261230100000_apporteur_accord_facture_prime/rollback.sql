DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "challenges_mandats_facture") THEN
    RAISE EXCEPTION 'challenges_mandats_facture contient des preuves : retour arrière refusé';
  END IF;
END $$;
DROP TABLE "challenges_mandats_facture";
DROP FUNCTION "challenges_mandats_facture_garde"();
