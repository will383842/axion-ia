-- Chantier 39, PR B3 bis : migration ADDITIVE (une valeur d'énumération, rien d'autre).
-- Aucune ligne créée, rien supprimé. La photo n'entre dans aucun job : un ancien worker n'en lit jamais.
-- Aucune ligne `photo` ne doit exister avant que l'app porte ce client (émetteur : la fiche de la console).
ALTER TYPE "type_piece_apporteur" ADD VALUE IF NOT EXISTS 'photo';
