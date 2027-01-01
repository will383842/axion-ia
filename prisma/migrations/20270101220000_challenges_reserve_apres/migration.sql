-- Challenge réservé à ceux qui ont fini le challenge désigné.
--
-- AJOUT SEUL : une colonne nullable, sans valeur par défaut, sans clé étrangère, sans index. La migration
-- n'écrit aucune ligne : tout challenge déjà en base la garde vide, et rien ne change pour lui. Aucun code ne la
-- lit encore.
--
-- Fenêtre app/worker : l'ANCIEN client Prisma ignore la colonne. Le NOUVEAU client la demande : sur une base pas
-- encore migrée, une lecture de "challenges_apporteur" sans `select` échoue (P2022). Après la mise en ligne,
-- vérifier la colonne `reserve_apres_id` en base, pas seulement le déploiement vert.

ALTER TABLE "challenges_apporteur" ADD COLUMN "reserve_apres_id" UUID;
