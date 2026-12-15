# Revue groupée 3 : #3737, #3735, #3733, #3729, #3726, #3719, #3717

Relecture en lecture seule, le 2026-12-15, sur les têtes des PR (`gh pr view <n> --json headRefOid`) et sur les
branches `-v2` poussées après le verdict de la revue groupée 2. Aucun code modifié. Les images de partage ont
été rendues (route appelée dans Vitest, PNG regardé) et comparées à la plaquette
(`origin/docs/plaquette-images-reference:docs/images/plaquette-identite-visuelle.html`).

## ⚠️ À lire d'abord : les correctifs ne sont pas sur les PR

Les quatre PR corrigées après la revue groupée 2 pointent **toujours sur l'ancienne tête**. Les correctifs sont
sur des branches `-v2` qu'aucune PR ne porte :

| PR    | Tête de la PR (`gh`)                          | Branche corrigée, sans PR                     |
| ----- | --------------------------------------------- | --------------------------------------------- |
| #3729 | `feat/equipe-section-williams` `e48609dbb`    | `feat/equipe-section-williams-v2` `27a39040d` |
| #3726 | `feat/og-fondateur-charte` `3f954edba`        | `feat/og-fondateur-charte-v2` `0f6a71dc8`     |
| #3719 | `fix/og-equipe-logo-rectangle` `ee586c41b`    | `fix/og-equipe-logo-rectangle-v2` `bfcaa69ec` |
| #3717 | `fix/fiche-mobile-2-page-allegee` `59f393d31` | `fix/fiche-mobile-2-v2` `7e6706d4c`           |

Fusionner ces quatre PR telles quelles livrerait le code que la revue 2 a refusé. Il faut soit pousser la `-v2`
sur la branche de la PR (`git push --force-with-lease origin <v2>:<branche de la PR>`), soit ouvrir une PR depuis
la `-v2` et fermer l'ancienne. Chaque verdict ci-dessous dit ce que vaut la PR **et** ce que vaut sa `-v2`.

## Synthèse

| PR    | Branche                            | Verdict PR     | Verdict de la `-v2`               |
| ----- | ---------------------------------- | -------------- | --------------------------------- |
| #3737 | test/mineurs-equipe-3720-3708-3713 | **BONNE**      | —                                 |
| #3735 | fix/fiche-mobile-3-pastilles-hub   | **BONNE**      | —                                 |
| #3733 | feat/images-lot6-icones-manifeste  | **BONNE**      | —                                 |
| #3729 | feat/equipe-section-williams       | **À CORRIGER** | bonne : à porter sur la PR        |
| #3726 | feat/og-fondateur-charte           | **À CORRIGER** | **À CORRIGER** (régression #3708) |
| #3719 | fix/og-equipe-logo-rectangle       | **À CORRIGER** | bonne : à porter sur la PR        |
| #3717 | fix/fiche-mobile-2-page-allegee    | **À CORRIGER** | **À CORRIGER** (corps de PR faux) |

Conflits : seule la tête de **#3719** est en conflit avec `main` (`src/app/api/og/equipe/[slug]/route.tsx`).
Les trois PR neuves et les quatre `-v2` fusionnent sans conflit avec `main` et entre elles (`git merge-tree`,
toutes les paires).

---

## #3737 : mineurs de #3720, #3708, #3713 : BONNE

- `src/server/actions/equipe/collaborateurs.ts:670` : les `extras` (hub de l'ancien type, zones) ne partent plus
  qu'avec le premier appel de `revaliderFicheEquipe`. Juste : le second appel purge la fiche à la nouvelle
  adresse, les zones étaient purgées deux fois. Test ajouté (`collaborateurs.spec.ts:556`) qui échoue sans le
  correctif.
- Assertions durcies (`toBeTruthy` → valeurs exactes) : région de la fiche v2, liens du héros, nœud
  `affiliation`, fiche `williams` présente exactement une fois au plan.
- `Footer.tsx:85` : commentaire réécrit sans « apporteur » ni « indépendant ». L'URL `/devenir-commercial-ia`
  reste citée : c'est une route existante, pas du texte public.
- Vitest (`src/server/actions/equipe`, `src/lib/equipe`, `src/components/equipe`, `src/components/nav`, plan du
  site) : 142 fichiers, 1 586 tests verts.
- Remarque, non bloquante : si le premier appel de purge échoue (plafond, Cloudflare), les zones ne sont plus
  retentées par le second. L'ISR reprend la main ; acceptable.

## #3735 : mobile lot 3, pastilles, « Autre sujet », hub : BONNE

- `fiche-v4-ajouts-css.ts:61` : pastilles de villes à 44 px, `max-width:100%`, `overflow-wrap:anywhere`, aucun
  `nowrap` : une ville longue passe à la ligne au lieu de déborder.
- `hub-maquette-css.ts:3823` et `hub-maquette.css:3818` modifiés à l'identique : lien de titre de rôle à 44 px.
- `UnifiedContactForm.tsx:945` : « Autre sujet » en `min-h-11 max-w-full text-sm`, sans troncature.
- Vitest (`src/components/equipe`, `src/components/forms`) : 56 fichiers, 520 tests verts.
- Remarque : le test lit le CSS par chaîne, pas un rendu à 360 px. Rien d'inquiétant dans les règles, mais la
  mesure réelle reste à faire après la mise en ligne.

## #3733 : icônes et manifeste dérivés de l'icône officielle : BONNE

- `src/app/icon.png` et `src/app/apple-icon.png` ont les mêmes empreintes que `docs/images/icon.png` et
  `apple.png` de la plaquette (vérifié en md5). `public/icons/icon-512.png` (36 Ko) et `favicon.ico` en sont
  dérivés ; le test le contrôle au pixel près. C'est la proposition de la § 4 de la plaquette.
- Manifeste : nom en entier « Axion-IA.com », aucun mot interdit, 512 ajouté (exigé pour l'installation).
- Vitest (`tests/unit/icones`, `src/app/__tests__`) : 18 fichiers, 147 tests verts.
- Remarques, non bloquantes :
  - `src/app/manifest.ts:28` passe `theme_color` à l'encre `#14100e`, mais `src/app/[locale]/layout.tsx:177`
    garde `themeColor: "#c24a1b"` (terracotta, couleur retirée de la charte). La barre du navigateur et l'écran
    de lancement n'auront pas la même couleur. À aligner dans un lot suivant, sur décision de Will.
  - Plus aucune icône `maskable` : défendable (l'icône officielle n'a pas de zone sûre), Android l'affichera dans
    un cadre blanc.
  - La plaquette dit « Décision à valider » pour cette dérivation : la fusion vaut validation.

## #3729 : section « L'équipe d'Axion-IA.com » sur la page de Williams : À CORRIGER

**Bloquant : la PR porte toujours le code refusé par la revue 2.** Tête `e48609dbb`,
`src/lib/equipe/section-williams.ts:42-46` : `m.slug` et `m.firstName` bruts, sans `membresIndexablesEquipe` ni
`fichePublique` (liens en 404, nom de famille possible, slugs techniques). Correction : porter la `-v2` sur la PR.

**`feat/equipe-section-williams-v2` : bonne.**

- `section-williams.ts:41-47` : liste filtrée par `membresIndexablesEquipe`, puis prénom et slug pris dans
  `fichePublique(ficheDepuisMembre(m).fiche)`. Tests ajoutés : slug réécrit, fiche refusée.
- `SectionEquipeWilliams.tsx:1` : `Link` de `@/i18n/navigation` (`/equipe/[slug]` existe dans `routing.ts:157`) ;
  ville en `text-base` (16 px).
- Aucune photo, vocabulaire propre, composant serveur, JSON-LD `ItemList` sans `worksFor` ni `employee`.
- Résultats Vitest : voir « Tests des `-v2` » en bas.
- Remarque : `revaliderFicheEquipe` fait désormais un appel de purge de plus à chaque fiche (la page de
  Williams). Avec #3719-v2, qui ajoute `/api/og/equipe/<slug>` à `cheminsPublicsFiche`, les deux touchent
  `revalider.spec.ts` : relancer `src/lib/equipe` sur le résultat de la seconde fusion.

## #3726 : image de partage du fondateur : À CORRIGER

**Bloquant 1 (tête de la PR, `3f954edba`) : version claire, pas la version encre.** Rendu regardé : moitié
gauche ivoire, titre encre. La plaquette donne « Fondateur (version encre, validée sur proposition) ».
`src/app/api/og/equipe-williams/gabarit.tsx:40` `background: IVOIRE`, `:42` `color: ENCRE`, `:50` et `:56`
lueur pêche et points sombres, `:112` pastille à coins de 10 px, `:160` voûte cerclée d'encre. Inchangé depuis
la revue 2.

**`feat/og-fondateur-charte-v2` : l'image est bonne, mais la branche casse #3708.**

- Image rendue : panneau encre et points clairs, lueur braise, logo rectangle, « Williams Jullin, » en ivoire,
  pastille brique en pilule, phrase, voûte à anneau crème, cachet encre et safran. Conforme à la plaquette.
  Arche lime morte retirée. `FOUNDER.fullName`, aucun mot interdit.
- **Bloquant 2 : `src/app/[locale]/equipe/[slug]/page.tsx` défait le fil d'Ariane des fiches vers leur hub
  (#3708).** La `-v2` retire l'import et le `cache` de `hubDuMembre` (`page.tsx:62`), le calcul de `hub`, et
  rend `buildGrapheCollaborateur(publique, contenu)` sans `hub` (`page.tsx:416`) et `ProfilCollaborateur` sans
  `hub` (`page.tsx:418-424`). Cause probable : `page.tsx` repris d'un état antérieur à #3708. Vérifié :
  `src/app/[locale]/equipe/[slug]/__tests__/fil-ariane-hub.spec.tsx` échoue sur la `-v2`
  (« hub indexable : 4 niveaux en JSON-LD, positions 1 à 4 dans l'ordre »).
  Correction : dans `page.tsx`, ne garder que la ligne `alt` (`page.tsx:175`) et rétablir tout le reste tel
  qu'il est sur `main`.
- Remarque : sur la plaquette, le souligné du nom est `#ff8f6b` (braise douce) ; la `-v2` garde la braise
  `#ff5a1f`. Écart léger, à laisser ou aligner.

## #3719 : image de partage des collaborateurs : À CORRIGER

**Bloquants (tête de la PR, `ee586c41b`), inchangés depuis la revue 2 :** conflit avec `main` sur
`src/app/api/og/equipe/[slug]/route.tsx` ; pastille par `roleCollaborateur()` (« Collaboratrice ou
collaborateur d'Axion-IA.com à Lyon » sur trois lignes, `route.tsx:115`), différente de la plaquette ; trois
arches absentes de la plaquette (`route.tsx:307-325`). Correction : porter la `-v2` sur la PR.

**`fix/og-equipe-logo-rectangle-v2` : bonne.**

- Fusionne sans conflit avec `main`.
- `mise-en-page.ts:82` `rolePastille` : « Collaboratrice IA », « Collaborateur IA », « Collaborateur·rice IA »,
  le texte exact de la plaquette, sur une ligne (vérifié sur le rendu neutre avec « Marie-Charlotte »).
- Arches retirées. Rendus regardés (elle, lui, neutre) : panneau encre, logo rectangle, prénom et virgule,
  souligné, pastille, accroche, soleil, voûte, cachet ; couleurs de famille de la § 2 de la plaquette. Aucun
  débordement, prénom composé sur deux lignes.
- Aucune photo dans le dépôt : le portrait est lu sur le disque de production, silhouette sinon.
- Vitest (`src/app/api/og/equipe`, `src/lib/equipe`) : 74 fichiers, 845 tests verts.
- Remarques, non bloquantes : `familles.ts` garde le champ `ar` (arches), désormais inutilisé ; les tuiles
  « Nantes · 44 » et « 16 ans de métier » de la plaquette restent absentes (choix « aucun nombre », à faire
  valider par Will).

## #3717 : version téléphone allégée : À CORRIGER

**Bloquant (PR et `-v2`) : le corps de PR décrit toujours trois comportements que le code n'a pas.** Corps sur
GitHub mis à jour pour la dernière fois le 2026-12-14 à 19:19 UTC, avant la revue 2 ; la `-v2` n'apporte pas
de corps corrigé.

1. « FAQ : toutes les questions fermées dans le HTML », « `::details-content` » : faux. `FaqFiche.tsx` n'est pas
   modifié ; `fiche-mobile-allegee.spec.tsx:142` vérifie au contraire « seule la première question est ouverte
   (comme sur main) ».
2. « Partout en France : chiffres et légende masqués » : faux. `fiche-v4-mobile-css.ts:23-25` garde la légende
   (« jamais masquée ») et ne masque aucun chiffre.
3. « Une seule liste de 6 villes au plus » : faux. `ZoneCollaborateur.tsx:96` et `:105` gardent deux listes de
   6 au plus chacune. Le commentaire `ZoneCollaborateur.tsx:16` (« une seule liste ») est faux lui aussi.

Correction : réécrire ces trois lignes du corps de PR et le commentaire de `ZoneCollaborateur.tsx:16` (ou le
code, si Will veut vraiment ces trois comportements), puis porter la `-v2` sur la PR.

**Ce que la `-v2` corrige bien :** la ligne « Secteurs connus » (`SectionsPersonneA.tsx:125`) et le ruban
`b-sol` (`PreuvesFiche.tsx:35`) ne sont masqués sur téléphone que si la carte de secteurs détaillée existe
(`v2.secteurs.length > 0`). Une fiche sans secteurs détaillés montre donc encore ses secteurs.

Le reste est sain : CSS seul sous `@supports selector(:has(*))`, `details` natifs de 44 px, texte gardé dans le
HTML, rien ne change à partir de 600 px, étiquette « vous êtes ici » bornée à 8 px des bords.

Remarques, non bloquantes :

- `fiche-v4-mobile-css.ts:22` : `.sv .lt{white-space:nowrap}`. Les libellés actuels sont courts
  (« La transformation »), mais le repli `s.labelFr` d'un service inconnu pourrait déborder à 360 px.
- Les boutons de repli sont des `details` vides : un lecteur d'écran annonce « développé / réduit » sans lien
  avec le contenu masqué (pas d'`aria-controls` possible sur `summary`). Acceptable ; à garder en tête.

---

## Tests des `-v2`

Vitest lancé sur un arbre extrait de chaque branche (`git archive`), avec les `node_modules` et le client
Prisma du dépôt :

| Branche                           | Périmètre                                                                | Résultat                                           |
| --------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------- |
| `feat/equipe-section-williams-v2` | `section-williams.spec.tsx`, `src/lib/equipe`, `src/app/[locale]/equipe` | 87 fichiers, 889 tests verts                       |
| `feat/og-fondateur-charte-v2`     | `src/app/[locale]/equipe`, `src/components/equipe`                       | **1 rouge** (`fil-ariane-hub.spec.tsx`), 434 verts |
| `fix/og-equipe-logo-rectangle-v2` | `src/app/api/og/equipe`, `src/lib/equipe`                                | 74 fichiers, 845 tests verts                       |
| `fix/fiche-mobile-2-v2`           | `src/components/equipe`, `src/app/[locale]/equipe`                       | 55 fichiers, 511 tests verts                       |

## Méthode

- Diffs lus avec `git diff $(git merge-base origin/main origin/<b>) origin/<b>` et `git show origin/<b>:<fichier>`.
- Têtes de PR lues avec `gh pr view <n> --json headRefName,headRefOid`.
- Images de partage rendues en appelant la route dans Vitest (arbre extrait par `git archive`), PNG regardés.
- Conflits : `git merge-tree --write-tree` avec `main` et entre toutes les paires.
- Vocabulaire : aucun « apporteur », « indépendant », « réseau » ni « commercial » dans les textes publics
  ajoutés ; « Axion-IA.com » en entier partout. Aucune photo de collaborateur ni aucun prix ajouté au dépôt.
- Non fait : rendu des pages à 360/390/430 px dans un navigateur (pas de serveur dans cet environnement) ;
  `pnpm typecheck` et `pnpm lint` non relancés sur chaque branche (la CI fait foi).
