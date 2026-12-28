-- Échéance figée d'une autofacture retardée par une information manquante (contrat, art. 5.4).
-- Additive : une colonne facultative, sans valeur par défaut. Aucune ligne existante n'est lue,
-- remplie ni effacée ; NULL = calcul habituel de l'échéance.
ALTER TABLE "pieces_autofacture_apporteur" ADD COLUMN IF NOT EXISTS "echeance_at" TIMESTAMPTZ(3);
