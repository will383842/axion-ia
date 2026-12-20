#4218 : BON
#4219 : BON AVEC RÉSERVES

Rien n'a été poussé sur les branches des deux PR.

## #4218 : restes R1 à R3 de l'avenant 2.11, tête `c50c5ab137`

Un seul commit, 4 fichiers, au-dessus de la tête relue de #4205 (`785cb66bab`). Comparé à `CORR-4205-R123.md` et au verdict `relecture-4205-reunie-b`.

- **R1 : fait.** `VueAccueil.tsx:1033` passe `tableauxAuClavier` seulement quand `choix.gabarit` est présent. Sans gabarit, l'élément est écrit exactement comme avant (`<ContratLisible texte={texte} />`) : le rendu 2.9 ne bouge pas. Le test `accueil-contrat-tableaux-clavier.spec.tsx` exige `tabindex="0"` avec le gabarit 2.11 et aucun sans.
  - **Contre-épreuve rejouée :** j'ai retiré `tableauxAuClavier` : le test « avec le gabarit 2.11 » rougit (1 échec sur 4). Remis.
- **R2 : fait.** Le nouveau scénario (2.6 → 2.8 puis 2.8 → 2.11 enregistrés, interrupteur éteint) vérifie les deux titres, « contrat en vigueur » sur la seconde seulement, et le contrat signé « 2.6 ».
  - **Contre-épreuve rejouée :** j'ai retiré `|| avenant?.versionCible === "2.11"` de `VueDocuments.tsx:201` : le test rougit (1 échec sur 4). Remis.
- **R3 : fait.** Les trois libellés de `outbox-policy.ts` sont neutres (« avenant au contrat »). Aucun test ni instantané ne cite les anciens (recherche sur `src` et `tests`).

### Constats

Aucun qui bloque, aucun avant la mise en service. Reste, comme dans le verdict d'origine, les conditions C1 à C4 de `relecture-4205-finale`, non concernées ici.

### Joué (tête `c50c5ab137`, résultats réels)

| Joué                                                                                                                                                               | Résultat                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| `tsc --noEmit`                                                                                                                                                     | vert                                                       |
| ESLint et Prettier sur les 4 fichiers touchés                                                                                                                      | verts                                                      |
| Vitest `_vues` + `src/server/email` + `tests/unit/ci` en entier + `structure-document` + `rate-limit` + `limites-connexion-admin` + `delai-interne-sous-le-budget` | 313 fichiers verts, 1 sauté ; 3 624 tests verts, 11 sautés |
| Contre-épreuves R1 et R2                                                                                                                                           | les deux rougissent, puis tout est remis                   |

Non joué : `next build`, `bundle:check`, Playwright, tests sur base réelle.

## #4219 : page provisoire enrichie, tête `af8b8cd233`

3 fichiers : nouveau `BlocAxionProvisoire.tsx`, une ligne dans `ProfilProvisoire.tsx`, un test. Comparé à `PAGE-PROVISOIRE-ENRICHIE.md` et à la charte.

### Vérifié, conforme

- **Rien sur la personne :** le composant ne reçoit aucune propriété. Le test vérifie l'absence de prénom et de ville.
- **Aucun prix :** les libellés viennent de `PRESTATIONS_NAV` (Audit IA, Formations IA, Implémentation IA, Coaching IA) et de `journee-ia-commun` (délai de 10 jours ouvrés, chemin `/journee-ia`). Pas de `€`, pas de `{{PRIX}}`.
- **Interdits :** aucun « Grenoble », aucun « Aucun gain garanti », aucune image ni icône (le test refuse `img` et `svg`), aucun avis ni logo client, rien sur une vérification de l'apporteur.
- **« Axion-IA.com »** écrit en entier dans le titre du bloc.
- **Pas de JavaScript client ajouté :** pas de `"use client"` dans le bloc ni dans les deux sources de données ; composant serveur sans état. `Link` vient de `@/i18n/navigation`, déjà dans le socle.
- **Place du bloc :** après les faits, avant le bouton (le test le vérifie par position).
- **Accessibilité :** H1 puis H2 (le bloc a son `aria-labelledby`) ; liste ordonnée étiquetée ; liens et cartes de 44 px au moins (mesuré au rendu : 44 px pour le lien « Découvrir la Journée IA », 119 à 143 px pour les cartes, 48 px pour le bouton) ; blanc sur brique et brun-gris sur blanc, contrastes suffisants ; pas de défilement horizontal à 390 px.
- **CLS :** aucun média, hauteurs données par le texte seul.
- **Charte :** titre de 7 mots (V8, 8 au plus) ; paragraphe de 22 mots (V1) ; frise numérotée en galets (B4, D18) ; pas de bleu dans le bloc.

### Réserves (rien ne bloque la fusion)

1. **Trois étapes écrites pour l'occasion** (`BlocAxionProvisoire.tsx:15-19`, « On repère vos tâches à alléger », etc.). La consigne demandait de réutiliser des textes existants plutôt que d'écrire du neuf. Elles ne parlent pas de la personne et sont cohérentes avec les services, mais elles ne viennent d'aucune source du site. **Correctif :** les faire valider par Will, ou les remplacer par la frise existante (hub, « Ce qui se passe ensuite »).
2. **Bouton principal bleu.** Dans le rendu de test, « Écrire à Camille » est bleu (`Cta` → variante `primary`, jeton `--color-primary`). La charte (§ 6) dit « aucun bleu » et V12 veut le bouton principal en orange brique. Le défaut existe déjà sur `main` (la PR ne touche pas `Cta`), mais la page est « refaite » et le bloc est posé juste au-dessus. **Correctif :** variante orange brique pour ce bouton, dans un lot séparé si besoin.
3. **Bloc très blanc.** Un seul cadre blanc sur ivoire, sans aplat d'appoint : correct, mais peu « visuel d'abord » (V4). À 1280 px, les trois galets sont étroits (texte sur 3 à 4 lignes) parce que le conteneur est `max-w-2xl`. Cosmétique.
4. **`bundle:check` non joué** (ni par l'auteur, ni ici). Le risque est faible (aucun client ajouté).

### Captures (données de test : « Camille, Lyon », faits fictifs)

`captures/page-provisoire-390.png` et `captures/page-provisoire-1280.png`. Rendu statique de `ProfilProvisoire` avec le CSS réel du site, **sans** les polices Manrope et Fraunces (polices de secours) : les proportions sont justes, pas la typographie.

### Joué (tête `af8b8cd233`, résultats réels)

| Joué                                                      | Résultat                                                   |
| --------------------------------------------------------- | ---------------------------------------------------------- |
| `tsc --noEmit`                                            | vert                                                       |
| ESLint et Prettier sur `src/components/equipe/provisoire` | verts                                                      |
| Vitest `provisoire` + `src/app/[locale]/equipe`           | 15 fichiers, 77 tests verts                                |
| Vitest `tests/unit/ci` en entier + `structure-document`   | 249 fichiers verts, 1 sauté ; 2 276 tests verts, 11 sautés |
| Contre-épreuve : ligne `<BlocAxionProvisoire />` retirée  | « affiche le bloc commun… » rougit ; remise                |

Non joué : `next build`, `bundle:check`, Playwright, `rate-limit` et `limites-connexion-admin` (non touchés).
