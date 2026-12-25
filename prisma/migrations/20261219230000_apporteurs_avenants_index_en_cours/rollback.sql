-- Rollback de 20261219230000_apporteurs_avenants_index_en_cours. Seulement sur décision du fondateur.
-- Rien n'est supprimé ni modifié dans les données : seuls les index changent.
--
-- L'ancien index est recréé EN PREMIER : s'il ne peut pas l'être (un apporteur porte déjà deux avenants
-- enregistrés, ou un enregistré et un en cours), la transaction échoue et RIEN ne change. Il faut alors
-- corriger vers l'avant : le code de l'avenant n° 2 a besoin des nouveaux index.
BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_avenants_une_active_uniq" ON "apporteur_avenants"("apporteur_id") WHERE "statut" IN ('propose', 'accepte', 'enregistre');
DROP INDEX IF EXISTS "apporteur_avenants_un_enregistre_par_version_uniq";
DROP INDEX IF EXISTS "apporteur_avenants_un_en_cours_uniq";
COMMIT;
