-- MIGRATION ADDITIVE : une VALEUR ajoutée à l'énumération du journal d'effacement
-- (`cible_effacement`, type SQL de `CibleEffacement`). Aucune table, colonne ni ligne touchée.
-- Plan 39 (39-1) : aucun code n'écrit cette valeur ici ; l'écrivain et le rejeu de la corbeille
-- d'envoi viennent avec 39-3, après la mise en ligne de cette migration (fenêtre app/worker).
-- IF NOT EXISTS : rejouable sans erreur. Migration à part : ADD VALUE ne se mélange pas aux colonnes.
ALTER TYPE "cible_effacement" ADD VALUE IF NOT EXISTS 'email_outbox';
