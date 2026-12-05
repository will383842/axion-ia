-- Rollback de 20261206150000_apporteurs_challenges_annonce_affiche.
-- Seulement sur décision du fondateur : la table des annonces prouve qu'un apporteur a déjà reçu (ou non) l'annonce
-- d'un challenge ; la perdre ferait renvoyer l'e-mail. Sauvegarder d'abord (\copy côté client psql) ; ne rien supprimer.
--   \copy "challenges_annonces" TO 'challenges_annonces_20261206.csv' CSV HEADER
-- Pour mettre de côté plutôt que supprimer :
ALTER TABLE "challenges_annonces" RENAME TO "challenges_annonces_retire_20261206";
-- Les colonnes ajoutées à "challenges_apporteur" sont nullables et sans effet quand aucun code ne les lit : les laisser.
