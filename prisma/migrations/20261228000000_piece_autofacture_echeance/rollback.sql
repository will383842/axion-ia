-- Rollback de 20261228000000_piece_autofacture_echeance.
-- Seulement sur décision du fondateur, après sauvegarde. ORDRE : le code d'abord, la base ensuite.
-- Rien n'est détruit : la colonne est mise de côté par un renommage, avec ses dates (elles sont
-- imprimées sur les factures). La remettre : renommer en sens inverse.
ALTER TABLE "pieces_autofacture_apporteur" RENAME COLUMN "echeance_at" TO "echeance_at_r1228";
