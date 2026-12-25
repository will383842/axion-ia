-- Avenants des apporteurs : plusieurs avenants ENREGISTRÉS par apporteur (avenant n° 1 puis n° 2).
--
-- Avant : un seul index unique partiel, "apporteur_avenants_une_active_uniq", sur ("apporteur_id") pour les
-- statuts 'propose', 'accepte' ET 'enregistre'. Un apporteur dont l'avenant n° 1 est enregistré ne pouvait donc
-- recevoir aucun autre avenant.
--
-- Après :
--   · une seule ligne EN COURS ('propose', 'accepte') par apporteur ;
--   · une seule ligne 'enregistre' par apporteur ET par version cible.
--
-- Ordre : les deux nouveaux index sont créés AVANT que l'ancien soit retiré ; la table n'est jamais sans garde.
-- Les nouveaux index sont plus LÂCHES que l'ancien : toute donnée qui respectait l'ancien les respecte, la
-- création ne peut pas échouer sur les lignes existantes. Aucune ligne n'est lue, modifiée ni supprimée.
--
-- Le code en ligne se comporte à l'identique : `creerProposition` (src/features/apporteurs-reseau/avenant/depot.ts)
-- refuse déjà, AVANT d'écrire, tout apporteur qui a une ligne 'propose', 'accepte' ou 'enregistre'
-- (`avenantActif`) ; seule la course entre deux propositions simultanées atteignait l'index, et elle bute
-- toujours sur le nouvel index des lignes en cours (même erreur P2002, même message).
--
-- Retour arrière : rollback.sql (à lancer à la main, sur décision).

CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_avenants_un_en_cours_uniq" ON "apporteur_avenants"("apporteur_id") WHERE "statut" IN ('propose', 'accepte');

CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_avenants_un_enregistre_par_version_uniq" ON "apporteur_avenants"("apporteur_id", "version_cible") WHERE "statut" = 'enregistre';

DROP INDEX IF EXISTS "apporteur_avenants_une_active_uniq";
