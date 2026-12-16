# Relecture — porte qualité (branche `cg/porte-qualite`, commit `ceab53d66d`)

Date : 2026-12-16 · Périmètre : le seul commit `ceab53d66d` (le reste est la PR #3818, déjà relue).
Référence : défauts G6 et M8 de `AUDIT-PAGES-SEO-GEO.md` (plans privés, lu seulement).

## Verdict : À CORRIGER, corrigé sur la branche (commit `caa1e23c`) → BON après ce correctif

Le commit va dans le bon sens. Il ne baisse aucun seuil de la porte (`h2Min`/`h2Max`,
B08 40-60, seuils de publication 75/60 inchangés) et il dégonfle le score SEO. Deux
défauts restaient. Ils sont corrigés et testés sur `cg/porte-qualite`.

### Ce qui est bon

- **M8, score mesuré.** Image : 0 point tant que rien n'est mesuré, au lieu de 6 accordés
  d'office. Canonique : posée seulement si le slug est en kebab-case. H1 : 0 si le titre
  est vide. Le score baisse, il ne monte pas.
- **M8, RegExp.** Le mot-clé est échappé (`echapperRegExp`) avant `new RegExp`. Les
  mots-clés avec `(` ou `+` ne font plus planter le score.
- **G6, réponse directe.** Les consignes des générateurs et le score SEO passent à 40-60
  mots (= B08).
- **Tests.** Le test qui attendait `imageCount: 1` est devenu plus strict (0), pas plus
  laxiste. Les nouveaux tests couvrent 8 H2 + Sources, 9 H2 refusés et les métacaractères.
- L'auteur JSON-LD reste crédité (3 points). C'est justifié : `auteurArticleJsonLd` est bien
  rendu par `blog/[slug]/page.tsx`.

### Défauts trouvés (corrigés dans `caa1e23c`)

1. **Exemption « Sources » trop large (B11 et score SEO).** Tout H2 dont le texte est
   « Sources » était retiré du compte, où qu'il soit et autant de fois qu'il apparaît.
   Exemple : 8 vrais H2, un « Sources » écrit par le modèle au milieu, puis le « Sources »
   ajouté en fin d'article. On compte alors 8 H2 et l'article passe, alors que la page en
   affiche 10. **Correctif :** seul le **dernier** H2 est exclu, et seulement s'il s'appelle
   « Sources » (c'est la place de `appendSourcesSection`). Testé dans
   `porte-h2-sources.spec.ts` (Sources au milieu → échec) et `seo-score-mesure.spec.ts`
   (Sources au début, Sources répété).
2. **G6 à moitié aligné : la relance et la réparation demandaient encore 40-80.**
   `META_LENGTH.directAnswerWords` (texte de la relance dans `relance-sortie.ts`) et
   `MAX_DIRECT_ANSWER_WORDS` (consigne de `ensureDirectAnswer`) disaient encore « 40 à 80
   mots ». Un modèle relancé ou réparé pouvait rendre 70 mots, et B08 retenait l'article.
   **Correctif :** les deux passent à 40-60. Les tests `meta-length.test.ts` et
   `ensure-direct-answer.test.ts` sont mis à jour.

### Points restants, sans correctif (à décider, pas des défauts nets)

- `relance-sortie.ts` ne relance que hors de **30-120 mots** (`DIRECT_ANSWER_RELANCE_MOTS`).
  Une réponse directe de 61 à 120 mots n'est donc pas relancée et échouera à B08. Resserrer
  ce plafond coûterait des relances : c'est une décision de coût.
- `scoreCanonical` : la condition `!canonical.endsWith("/blog/")` ne sert à rien, la RegExp
  refuse déjà la barre finale. Une URL `https://axion-ia.com/fr/blog` sans slug aurait 3
  points. Les appelants ne la produisent jamais (slug validé en amont), donc sans effet
  aujourd'hui.
- `articlePageSeoDefaults` donne une canonique `/fr/blog/<slug>` à tous les types, y compris
  ceux qui ne sont pas rendus sous `/blog/`. Ce défaut existait avant ce commit.

### Contrôles joués

- Vitest `src/server/content-gen` + `tests/unit` : 11 192 tests verts. 4 échecs dans
  `kb-ingest/url-extractor.spec.ts`, identiques sans mes changements (préexistants, sans
  rapport).
- Prettier 3.9.6 et ESLint sur les fichiers touchés : OK. `tsc --noEmit` (pre-commit) : OK.
