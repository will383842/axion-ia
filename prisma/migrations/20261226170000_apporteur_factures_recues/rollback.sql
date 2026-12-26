-- Rollback de 20261226170000_apporteur_factures_recues.
-- Seulement sur décision du fondateur, après avoir retiré le modèle de `schema.prisma` (et le code qui le lit)
-- et redéployé. REFUSÉ, sans rien changer, dès qu'une facture existe : ce sont des pièces comptables.
-- La migration reste inscrite comme appliquée : pour la remettre, rejouer migration.sql à la main.
BEGIN;
-- Le verrou vient AVANT le contrôle : une facture enregistrée pendant le retour arrière est vue, pas perdue.
LOCK TABLE "apporteur_factures_recues" IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "apporteur_factures_recues") THEN
    RAISE EXCEPTION 'apporteur_factures_recues contient des pièces comptables : retour arrière refusé';
  END IF;
END $$;
DROP TABLE "apporteur_factures_recues";
DROP FUNCTION "apporteur_factures_recues_garde"();
COMMIT;
