FAIT

# Correction AU1 — PR #4528, `claude/au1-textes-apporteurs`, commit 1f5a4264

- Points 1 et 2 : les deux tests attendent « Axion-IA.com », en dur.
- Point 3 : écrans et messages corrigés, y compris `ValidationRendezVous.tsx:133` ; tests des boutons alignés ; fichiers ajoutés à la garde, qui voit aussi un nom coupé en fin de ligne.
- Point 4 : surtitre et test corrigés. Absent du verdict : quatre rendus de référence figés contenaient l'ancien surtitre. Seule cette chaîne y est remplacée, sans régénération.
- Points 5 et 6 : `libelleRoleAccorde` et commentaire simplifiés ; accord « n » vérifié dans les deux tests.
- Points 7 et 8 : non touchés.
- À voir : l'en-tête de l'espace affiche « Axion-IA.com · Votre espace apporteur Axion-IA.com » (nom deux fois).

Tests : vitest vert sur apporteurs-reseau (570 fichiers), équipe, composants console et dossier en ligne (228), espace apporteur, pages console apporteurs, pages équipe et sitemaps (290) ; eslint, prettier et tsc verts. Non joués : E2E, build, CI complète (PR en brouillon).
