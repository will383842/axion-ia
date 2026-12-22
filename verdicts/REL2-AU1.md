BON

# Relecture finale AU1 — PR #4528, `claude/au1-textes-apporteurs`, commit 61664bfc

- Points 1 à 6 : corrigés, vérifiés dans le diff. Points 7 et 8 (non exigés) : non touchés.
- Retouche : l'en-tête de l'espace affiche « Axion-IA.com · Votre espace apporteur » ; test complété (nom une seule fois) et quatre rendus figés alignés sur cette seule chaîne.
- Fichiers de la PR : plus de texte visible « Axion IA » ou « Axion-IA » seul (il n'en reste que dans des commentaires).
- Carte et pages publiques de l'équipe : « Collaborateur » ou « Collaboratrice », pas d'« apporteur » visible trouvé.
- Reste hors PR, déjà sur `main`, non touché : nom de marque incomplet dans `candidature-recue.tsx:85, 86, 102, 103`, `guide-ia-envoi.tsx:106, 114, 136`, `src/lib/equipe/donnees/questionnaires.ts:123, 169, 222, 269, 272`, `consentements.ts:83, 98` (texte de consentement : à trancher), et des noms de PDF (« …-Axion-IA.pdf »). À traiter dans un autre lot.

Tests : vitest 1175 fichiers, 19187 tests passés, 0 échec (3 ignorés, 6 « todo ») ; tsc et eslint verts ; prettier vert sur les formats contrôlés par la CI (deux rendus figés `.html` non conformes, comme sur `main`).
Non joués : E2E, build, CI complète (PR en brouillon).
