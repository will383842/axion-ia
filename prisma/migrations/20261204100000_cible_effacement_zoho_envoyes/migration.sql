-- MIGRATION ADDITIVE : une VALEUR ajoutée à l'énumération du journal d'effacement
-- (`cible_effacement`, type SQL de `CibleEffacement`). Aucune table, colonne ni ligne touchée.
-- Déploiement en deux temps : aucun code n'écrit cette valeur ici ; l'écrivain et le rejeu viennent
-- avec #2815, après la mise en ligne de cette migration (fenêtre app/worker, cf. AGENTS.md).
-- IF NOT EXISTS : rejouable sans erreur.
ALTER TYPE "cible_effacement" ADD VALUE IF NOT EXISTS 'emails_zoho_envoyes';
