# Revue groupée 2 : verdicts (lecture seule, 15/12/2026)

Six PR relues avec `gh pr diff` et `git show origin/<branche>:<fichier>`. Référence images :
`origin/docs/plaquette-images-reference:docs/images/plaquette-identite-visuelle.html` (commit 754e3d655,
14/12/2026 20:34). Les deux images de partage ont été **rendues depuis leur branche** (route appelée, PNG
regardé) et comparées à la plaquette. Vitest relancé sur chaque branche : tout est vert (chiffres plus bas).
`pnpm typecheck` n'a pas été relancé (mémoire).

| PR    | Branche                           | Verdict                                        |
| ----- | --------------------------------- | ---------------------------------------------- |
| #3712 | fix/fiche-mobile-1-portrait-barre | **BONNE**                                      |
| #3717 | fix/fiche-mobile-2-page-allegee   | **À CORRIGER** (corps de PR faux sur 3 points) |
| #3726 | feat/og-fondateur-charte          | **À CORRIGER**                                 |
| #3719 | fix/og-equipe-logo-rectangle      | **À CORRIGER**                                 |
| #3729 | feat/equipe-section-williams      | **À CORRIGER**                                 |
| #3730 | feat/images-lot1b-hors-charte     | **BONNE**                                      |

Conflits : seule **#3719** est en conflit avec `main` (`src/app/api/og/equipe/[slug]/route.tsx`, à cause de
#3715). Les cinq autres fusionnent sans conflit avec `main` et entre elles.

---

## #3712 : portrait entier, barre à un bouton, titre réduit : BONNE

- Bonne cause trouvée : le cadre `aspect-[4/5]` + `inset:0` débordait de l'arche. `PortraitCollaborateur.tsx` :
  `h-full w-full` dans l'arche ; mobile : arche 4:5, `min(100%,240px)`. Les images ne sont plus coupées.
- Barre fixe à un bouton de 48 px, `padding-bottom: calc(88px + env(safe-area-inset-bottom))` réservé,
  remis à 0 en paysage bas (`max-height:500px`). Aucun JS ajouté. `sizes` ajusté (variante 640 au LCP mobile).
- Mesures de la PR : aucun débordement à 360, 390 et 430 px.
- Vitest `src/components/equipe` : 40 fichiers, 424 tests verts.
- Remarque, non bloquante : vérifié par l'auteur sur le héros seul, pas sur la page entière. À regarder après
  la mise en ligne : l'espace en bas de page à 390 px (barre + pied de page).

## #3717 : version téléphone allégée : À CORRIGER

Le code est sain : CSS seul, `details` natifs, `:has()` sous `@supports`, texte gardé dans le HTML, rien ne
change à partir de 600 px. Vitest `src/components/equipe` : 41 fichiers, 430 tests verts.

**Bloquant : le corps de PR décrit trois comportements que le code n'a pas.** Will validerait sur une
description fausse :

1. « FAQ : toutes les questions fermées dans le HTML », « `::details-content` » : faux. `FaqFiche.tsx` n'est
   pas modifié, et le test le confirme : `src/components/equipe/__tests__/fiche-mobile-allegee.spec.tsx:142-147`
   (« seule la première question est ouverte (comme sur main) »).
2. « Partout en France : chiffres et légende masqués » : faux. `src/components/equipe/fiche-v4-mobile-css.ts:24`
   garde la légende (« jamais masquée »), et aucune règle ne masque les chiffres.
3. « Une seule liste de 6 villes au plus » : faux. `src/components/equipe/ZoneCollaborateur.tsx:96` et `:105`
   gardent **deux** listes de 6 au plus chacune.

À faire : corriger le corps de PR, ou le code si Will veut vraiment ces trois comportements.

Remarques, non bloquantes :

- Sur une fiche sans carte de secteur détaillée (`v2.secteurs` vide, la section n'est pas rendue), la ligne
  « Secteurs connus » est masquée (`SectionsPersonneA.tsx:125`, classe `dbl`) et le bandeau `b-sol` aussi
  (`PreuvesFiche.tsx:33`). Sur téléphone, les secteurs ne se voient alors nulle part.
- Cible « ≤ 13 écrans à 390 px » : la PR mesure 13,1 (annoncé).
- Les mêmes replis s'appliquent à la page de Williams (annoncé).

## #3726 : image de partage du fondateur : À CORRIGER

Rendu de `/api/og/equipe-williams` regardé : 200, 1200 × 630, nom, pastille et phrase justes. Vocabulaire
propre, `FOUNDER.fullName`, aucune photo de collaborateur. Vitest : 13 fichiers, 75 tests verts.

**Bloquant : image non conforme à la plaquette validée.** La plaquette donne « Fondateur (version encre,
validée sur proposition) », et son en-tête dit « Une seule charte : panneau encre + points, […] titre blanc ».
La PR rend une moitié gauche **ivoire** avec un titre **encre** :

- `src/app/api/og/equipe-williams/gabarit.tsx:40` `background: IVOIRE` → encre `#14100e` ;
- `gabarit.tsx:42` `color: ENCRE` → titre, pastille et phrase en ivoire `#faf8f3` ;
- `gabarit.tsx:50` et `:56` : lueur pêche et points sombres → lueur braise et points clairs, comme sur la
  plaquette (et comme #3719).

La PR invoque une « maquette validée par Will le 14/12/2026 » (claire), mais la PR date du 14/12 à 20:13
(heure de Paris) et la plaquette de référence est **postérieure** (20:34). C'est elle qui fait foi.

À aligner dans la même passe :

- `gabarit.tsx:112` : pastille en `borderRadius: 10` ; la plaquette a une pilule (`border-radius:40px`).
- `gabarit.tsx:160` : la voûte porte un trait encre de 8 px ; la plaquette a un anneau crème de 10 px
  (`box-shadow:0 0 0 10px #fff2c8`).
- `gabarit.tsx:154` : l'arche lime (x 1010-1090) est entièrement cachée derrière la voûte (x 752-1092).
  C'est un élément mort : le retirer ou le déplacer.

## #3719 : image de partage des collaborateurs, couleurs par famille : À CORRIGER

Rendus regardés (elle, neutre avec prénom composé long, photo de test) : panneau encre, logo rectangle,
prénom et virgule, souligné, pastille, cachet, couleurs de famille conformes au § 2 de la plaquette. Aucun
débordement, le prénom long passe sur deux lignes. Vocabulaire propre. La purge de `/api/og/equipe/<slug>`
est ajoutée et testée. Vitest `src/app/api/og` + `src/lib/equipe` : 74 fichiers, 829 tests verts.

**Bloquants :**

1. **Conflit avec `main`** sur `src/app/api/og/equipe/[slug]/route.tsx` (en-tête et textes modifiés par
   #3715). À rebaser, puis relancer `route.test.ts`.
2. **Texte de la pastille différent de la plaquette.** `route.tsx:115` utilise `roleCollaborateur()`, ce qui
   donne « Collaboratrice d'Axion-IA.com à Lyon » et, pour le neutre, « Collaboratrice ou collaborateur
   d'Axion-IA.com à Lyon » sur **trois lignes**. La plaquette écrit « Collaboratrice IA à Nantes »,
   « Collaborateur IA à Lyon », « Collaborateur·rice IA à Lille » : une ligne, la marque n'est pas répétée à
   côté du logo. Aligner sur la plaquette, ou faire trancher Will.

Remarques, non bloquantes (écarts à la plaquette à faire valider) :

- Trois arches ajoutées pour toutes les familles (`route.tsx:308` et suivantes) : la plaquette n'en a pas sur
  les fiches collaborateur (soleil + voûte ou silhouette + cachet).
- Les deux tuiles du bas (« Nantes · 44 », « 16 ans de métier ») sont absentes. Le choix « aucun nombre » se
  défend, mais il diffère de la plaquette.
- Prénom à 128 px au plus (176/146 sur la plaquette) : acceptable.
- Après fusion avec #3729, `revalider.spec.ts` est touché par les deux PR : la fusion automatique passe, mais
  il faut relancer `src/lib/equipe` sur le résultat.

## #3729 : section « L'équipe d'Axion-IA.com » sur la page de Williams : À CORRIGER

Vitest (section, `src/lib/equipe`, `src/app/[locale]/equipe`) : 87 fichiers, 880 tests verts. Aucune photo,
vocabulaire propre, composant serveur.

**Bloquant : la liste ne passe pas par le filtre public des fiches.** `src/lib/equipe/section-williams.ts:42-46`
prend `m.slug` et `m.firstName` bruts de `listPublishedMembers()`. Elle saute la garde que le hub, le plan
du site et `llms` appliquent tous (`membresIndexablesEquipe`, `src/lib/equipe/hub.ts:128-136` :
`fichePublique(ficheDepuisMembre(m).fiche)?.slug === m.slug`, slugs techniques, `manon`). Conséquences :

- liens vers des fiches en **404** quand `fichePublique` réécrit le slug ou refuse la fiche
  (`src/app/[locale]/equipe/[slug]/page.tsx:421-422`) ; les mêmes URL sont publiées dans le JSON-LD `ItemList` ;
- **nom de famille exposé** : un slug qui le contient (justement le cas que `fichePublique` réécrit), ou un
  `firstName` saisi en entier, alors que la fiche n'affiche que `fichePublique(...).nom` ;
- slugs techniques (`questionnaire`, `retrait`, `carte`) listés s'ils existent en base.

Correction : partir de `membresIndexablesEquipe(membres)` (décider si `manon` reste exclue), puis prendre le
prénom et le slug de `fichePublique(ficheDepuisMembre(m).fiche)`. Ajouter un test : slug réécrit ⇒ absent,
ou présent avec le slug public.

Remarques, non bloquantes :

- `src/components/equipe/SectionEquipeWilliams.tsx:1` et `:48` : `next/link` avec `/fr` écrit en dur, alors
  que les autres composants d'équipe passent par `@/i18n/navigation`.
- `SectionEquipeWilliams.tsx:53` : ville en `text-[15px]` ; #3712 passe justement le corps à 16 px sur
  téléphone.
- `pnpm typecheck` n'a pas tourné chez l'auteur (annoncé) : la CI doit le confirmer.

## #3730 : lot 1b, images hors charte masquées : BONNE

- Trois images à montant en euros masquées (motif `hors-charte` : noindex, hors des plans d'images,
  réversible). L'inventaire CSV est vérifié par un test.
- Titre meta « Rejoindre l'équipe Axion-IA.com » : il contient la marque, donc `buildProductMetadata` le passe
  en `absolute` (`src/lib/seo.ts`) et le gabarit « · Axion-IA » n'ajoute pas de doublon.
- Crédit : « Axion-IA.com » par défaut ; l'ancien « Axion-IA » est ramené au défaut, donc `resolveCreditHolder`
  rend toujours « Axion IA SAS ».
- Vitest (image-bank, galerie, titres, devenir-commercial-ia) : 48 fichiers, 718 tests verts.

Remarques, non bloquantes (déjà là avant la PR, hors périmètre) :

- `src/app/[locale]/devenir-commercial-ia/page.tsx:70` et `:75` : la meta description dit toujours « Devenez
  commercial IA indépendant », ce qui contredit le titre corrigé. À reprendre dans un lot de vocabulaire.
- Seules ~10 images sur 298 ont été ouvertes (annoncé) : le lot ne couvre pas les montants ni les logos de
  tiers dans des images au nom neutre.
