-- Chantier 39, PR B1 : migration ADDITIVE (valeur d'énumération + deux colonnes nullables).
-- Aucune ligne créée, rien supprimé. Un ancien client Prisma ignore les colonnes ; aucune ligne
-- `autre` ne doit exister avant que l'app ET le worker portent ce client (émetteur : PR B3).
ALTER TYPE "type_piece_apporteur" ADD VALUE IF NOT EXISTS 'autre';
ALTER TABLE "pieces_apporteur" ADD COLUMN "libelle" VARCHAR(120);
ALTER TABLE "pieces_apporteur" ADD COLUMN "deposee_par_admin_id" UUID;
