# AU5 — équipe 404

Verdict : FAIT

- PR : #4524 (brouillon), branche `claude/au5-equipe-404`
- Un slug jamais publié répond 404 ; la redirection reste pour une fiche déjà publiée puis retirée.
- Tests joués : vitest `src/app/[locale]/equipe` + `src/lib/equipe` (128 fichiers, 1492 tests verts) ; eslint, prettier, `tsc --noEmit` OK.
- Reste : CI de la PR, passage en « prête » ; test E2E `equipe-repli-contact` modifié mais non joué ici.
