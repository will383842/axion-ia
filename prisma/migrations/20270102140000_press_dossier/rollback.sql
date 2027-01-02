-- Rollback de 20270102140000_press_dossier.
-- Seulement sur décision du fondateur, AVANT ou juste après le retour à un code qui ignore le type
-- « press_dossier » : ses lectures du kit média échouent tant qu'une ligne porte cette valeur.
-- Les dossiers passent en brouillon (non publics) et changent de type (`brand_book`).
-- Aucune ligne ni aucun fichier n'est supprimé ; la valeur d'énumération et les trois colonnes restent.
-- Un ancien dossier se reconnaît ensuite à `page_count` ou `cover_storage_path` renseigné.
-- La ligne de `_prisma_migrations` reste.
UPDATE "press_media_assets"
SET "status" = 'draft', "kind" = 'brand_book'
WHERE "kind" = 'press_dossier';
