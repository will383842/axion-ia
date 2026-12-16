PR 3837 : BON
AFFICHE 3810 : BON

# Relecture PR 3837 (fond perdu 1,5 mm) et contrôle de l'affiche Journée IA (PR 3810 fusionnée)

- Relu le 16/12/2026.
- PR 3837 : branche `fix/supports-fond-perdu`, commit `048d126d` (base `d34fc72e`, qui contient déjà la fusion de #3810).
- Affiche : `origin/main` à `1c31b060` ; la PR 3810 y est fusionnée en `66d12316` avec son second commit « héros du recto sans chevauchement, prix du héros avec sa zone ».
- Aucun code modifié. Seul ce fichier est ajouté.

## Méthode

- Lecture du diff : 16 fichiers, +55 / −55 ; le seul changement de comportement est `FP = 3 → 1,5` et `SECU = 5 → 4` dans `fiche-pdf-primitives.tsx`. Le reste : commentaires, textes d'aide, attentes des tests.
- Rendu réel des PDF sur la PR **et** sur `origin/main`, avec les fonctions de production :
  - affiche (`rendreAfficheJourneeIaPdf`) : palettes « elle » (collaboratrice), « lui » (collaborateur) et neutre ; sorties bureau et imprimeur ; nom court et prénom + nom longs (« Marie-Josephine DELACROIX-BERTRAND ») ;
  - fiches (`rendreFichePdf`) : services, formation, audit, dirigeants, mise en place, loi IA, paiement (A4), prochaine étape (A5), avec un nom et un e-mail très longs ;
  - aide-mémoire (bureau seul) et carte de visite (recto + verso).
- Dimensions lues avec `pdfinfo`.
- Texte : position de chaque mot avec `pdftotext -bbox`, distance au bord de coupe.
- Images : rendu à 100, 150 et 300 ppp, planches regardées à l'œil.
- Fonds : pour chaque bord de chaque page imprimeur, comparaison du pixel au bord de la page et du pixel 3,5 mm en dedans.
- Sortie bureau : comparaison pixel à pixel PR / `main` à 100 ppp.
- Zone finie : page imprimeur recadrée de 1,5 mm, comparée à la page bureau à 300 ppp.

## 1. PR 3837 : BON

### Dimensions des PDF rendus

| Sortie | PR 3837 | `main` (avant) | Attendu |
| --- | --- | --- | --- |
| Fiches A4 imprimeur (services, formation, audit, dirigeants, mise en place, loi IA) | 213,00 × 300,00 mm | 216 × 303 | A4 + 2 × 1,5 |
| Affiche Journée IA imprimeur (2 pages, toutes palettes) | 213,00 × 300,00 mm | 216 × 303 | A4 + 2 × 1,5 |
| Fiche A5 « prochaine étape » imprimeur | 151,00 × 213,00 mm | 154 × 216 | A5 + 2 × 1,5 |
| Carte de visite (2 pages) | 88,00 × 58,00 mm | 88 × 58 | déjà à 1,5 mm, non touchée par la PR |
| Toutes les sorties bureau, aide-mémoire | 210 × 297 / 148 × 210 mm | identiques | inchangées |

- « paiement » et « aide-mémoire » n'ont pas de sortie imprimeur au catalogue (la route rend un 404) ; un rendu forcé de « paiement » en imprimeur reste 210 × 297, comme sur `main`.

### Rien de coupé, texte loin de la coupe

Distance minimale d'un mot au bord de coupe (bord fini), sortie imprimeur :

| Support | Mot le plus proche | Distance à la coupe |
| --- | --- | --- |
| Affiche (6 variantes) | « L'APRÈS-MIDI », bandeau du haut | 5,00 mm |
| Fiches A4 (6) | « AXION » du logo | 5,43 mm |
| Fiche A5 | « AXION » du logo | 6,43 mm |
| Carte de visite | « Lea » | 5,20 mm |

- Toutes au-dessus de 4 mm, et **identiques à `main`** : la PR ne déplace pas le contenu par rapport au bord fini ; elle ne réduit que le débord extérieur. La marge des fiches (`MARGE = 14 mm` depuis le bord fini) ne change pas.
- Planches regardées : aucun texte, QR, logo ou pastille coupé ou collé au bord, sur les trois palettes de l'affiche et les sept fiches.

### Fonds jusqu'au bord du fond perdu

- Sur chaque page imprimeur (affiche × 12 pages, 7 fiches, carte × 2), sur les quatre bords : **aucun** pixel blanc au bord de la page là où le fond est coloré 3,5 mm en dedans (bandeaux, héros, pied, halos, ivoire).
- Seule alerte de l'outil : la dernière colonne de pixels de la fiche A5, à droite, sur un fond ivoire (252, 250, 247 au lieu de 250, 248, 243). C'est de l'anti-crénelage, pas un liseré blanc ; même chose sur `main`.

### Sortie bureau inchangée

- 21 pages bureau (affiche × 12, 8 fiches, aide-mémoire) : **identiques au pixel près** entre la PR et `main`.
- Zone finie imprimeur recadrée de 1,5 mm contre la page bureau : seuls les contours diffèrent (décalage de 17,7 px, non entier, à 300 ppp, et palette « impression »). L'écart est plus faible que sur `main` à 3 mm (fiche formation 3,8 % contre 5,0 % ; affiche 2,9 % contre 4,3 %). Mise en page identique.

### Tests

- Les tests modifiés par la PR changent les attentes de 216 × 303 / 154 × 216 en 213 × 300 / 151 × 213. Aucun contrôle n'est retiré.
- Résultat de la suite `vitest` : voir la fin du fichier.

### Remarques non bloquantes (commentaires restés à 3 mm)

1. `fiche-pdf-primitives.tsx:7` dit encore « (216 × 303 mm … le contenu reste à 8 mm du bord) ». C'est 213 × 300 mm, et le contenu est à 15,5 mm du bord de la page (14 + 1,5).
2. `rendu/types.ts:7` dit encore « `fp` … 3 en « imprimeur » ».
3. La charte (`docs/charte/CHARTE-AXION-IA-COM.md`, l. 4177 et 4257) écrit encore « fond perdu de 3 mm » (version impression, et « Flyers … A5, 3 mm de fond perdu »), alors que `imprimes.ts` passe le flyer A5 à 1,5 mm. La charte est la source de vérité : la mettre à jour (sur décision de Will) pour qu'elle ne contredise pas le code.
4. `SECU` passe de 5 à 4 mm. Il ne sert qu'à `BORD_IMPRIMEUR`, que seuls les tests lisent (garde « tout mot à `BORD_IMPRIMEUR` du bord de la page ») : aucun effet sur le rendu. Cette garde passe de 5 mm à 4 mm de la coupe, ce qui correspond exactement à l'exigence « texte à 4 mm au moins ». Le rendu réel est à 5 mm au moins : il reste 1 mm de marge avant que la garde ne rougisse.

## 2. Affiche Journée IA sur `origin/main` : BON

Les deux points de `origin/verdict/rel-3810:.pr/relecture-3810.md` sont corrigés.

### A. Chevauchement du héros du recto : corrigé

- « … gains trouvés chez vous. » et l'étiquette « au moins » de la mini-jauge sont nettement séparés à 300 ppp, sur les trois palettes, en bureau et en imprimeur, avec le prénom et le nom longs.
- Recouvrement des boîtes `pdftotext -bbox` de « chez » et « au » : **2,08 pt** en bureau, **1,99 pt** en imprimeur (5,5 pt avant correction ; la relecture 3810 voyait 1,5 pt sur l'ancien `main`). Ce sont les hampes des boîtes ; les lettres ne se touchent pas.
- Le test ajouté par la correction (`affiche-journee-ia-sans-chevauchement.spec.tsx`) passe : 12 cas sur 12 (3 palettes × 2 sorties × 2 longueurs de nom). Il borne ce recouvrement à 2,2 pt et vérifie qu'aucun mot n'en recouvre un autre.

### B. Prix sans sa zone : corrigé

- Le héros affiche « Vous payez / 1 490 € HT / **une fois, en métropole** », lu depuis `PROMESSE.prixBas` (`affiche-journee-ia-pdf.tsx:667`), donc vu par les tests de texte.

### Pas de nouveau chevauchement

- Recto et verso regardés pour les trois palettes avec prénom et nom longs : nom sur deux lignes dans le pied, rien ne déborde, QR et légende « Scannez : la page de Marie-Josephine » en place.
- Le « 10 000 » géant qui mord sur « identifiés » est voulu, comme avant.
- Remarque déjà notée en 3810 (C.4), sans changement : la dernière ligne des mentions reste très près de la bande du bas. Rien n'est coupé.

## Ce qui reste

- PR 3837 : peut être fusionnée. Corriger à l'occasion les deux commentaires périmés et la charte (remarques 1 à 3).
- Affiche 3810 : rien à corriger sur le PDF.

## Résultat des tests (PR 3837)

- `vitest run src/features/apporteurs-reseau src/app/apporteur src/content/__tests__` sur la branche de la PR, après `prisma generate` : **710 fichiers, 9 095 tests verts** (3 ignorés, 6 à faire), aucun échec.
- Prettier : propre sur les 16 fichiers de la PR.
