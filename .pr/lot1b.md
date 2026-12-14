# Lot 1b — images hors charte

- **Titre meta** de `/devenir-commercial-ia` : « Rejoindre l'équipe Axion-IA.com » (page inchangée) ; tests de titre adaptés.
- **Titulaire / crédit par défaut** : `DEFAULT_COPYRIGHT_HOLDER` et `DEFAULT_CREDIT_TEXT` = « Axion-IA.com ». L'ancienne valeur « Axion-IA » (lignes en base, `@default` du schéma) est ramenée au défaut dans `resolveCopyrightHolder`, donc le crédit affiché reste « Axion IA SAS ». Le `@default` du schéma n'est pas changé (il demanderait une migration).
- **Masquage** : motif `hors-charte` dans `images-masquees.ts` (noindex, réversible, hors plans d'images, rien en 301) ; inventaire dans `docs/images/inventaire-hors-charte.csv` (3 images, toutes avec prix ou montant, ouvertes une à une). Tests : slugs du CSV masqués, non indexables donc hors plans.

- Vue mais **non masquée** : `axion-ia-transformation-chaos-devis-rentabilite-croissance-banniere` (devis factice en lorem ipsum, total « 5.550,00 € » minuscule et illisible ; c'est une vitrine du classement, `classement.spec.ts` interdit de la masquer). À trancher par Will.

## Ce qui n'a PAS pu être vérifié

- Seules ~10 images sur 298 ont été ouvertes (candidates repérées par leur slug : montants, devis, tarifs). Les autres ne sont pas relues : un prix ou un logo de tiers dans une image au slug neutre n'est pas détecté.
- Aucune mention « apporteur » / « indépendant » trouvée dans les slugs ; texte gravé dans les images non relu.
- Logos de tiers : les images déjà masquées en `marque-tiers` restent telles quelles ; pas de nouvelle revue.
- Les images de `/devenir-commercial-ia` ou hors `public/images` (apporteurs, villes-hero) ne sont pas couvertes.

Aucun changement `.github`, `legal.ts`, lockfile.

- `pnpm typecheck` : OK avec `--max-old-space-size=10000` (le tas par défaut de 4 Go ne suffit pas). Vitest ciblé vert, Prettier et ESLint propres.
