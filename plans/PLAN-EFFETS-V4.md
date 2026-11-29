# PLAN — Effets et rythme des vidéos V4 (Studio Axion IA)

> Plan d'exécution de l'architecte (Opus), 29/11/2026. Dépôt lu : `will383842/studio-axion-ia-public`, branche `master`,
> commit `ff930202`, plus la branche `video/LOGOS-BASE-v1` (`5b82c499`). Rien n'a été modifié dans le Studio.
> Les fiches ci-dessous sont faites pour des robots de code qui écrivent un patch sans lancer de commande, puis sont relus.

---

## 0. Ce que la lecture a montré (à savoir avant tout)

1. **Il existe déjà TROIS échelles de « niveau »**, qui ne se parlent pas :
   - `src/briques/dosage-motion/types.ts` : `aucun | sobre | equilibre | dynamique` (cran choisi par vidéo, écrit dans la
     commande : `CommandeFabrication.dosageMotion.cran`, `src/domaine/types.ts:1868`) ;
   - `src/briques/realisation/index.ts:28-35` : `Rythme = sobre | equilibre | dynamique` (intervalle visé entre deux
     changements : 5 s / 2,5 s / 2 s). Le face caméra l'appelle **en dur** : `rythme: "equilibre"`
     (`src/moteurs/montage-facecam/chaine.ts:682`) ;
   - `src/briques/intensite/types.ts` : `NiveauIntensite = sobre | equilibre | tres-dynamique` (chef d'orchestre de
     l'INTENSITÉ des effets, utilisé par l'avocat : `src/moteurs/montage-avocat/index.ts:759-884`).
     La fiche lancée `RYTHME-REFERENCE-v1` ajoute une quatrième échelle (`sobre | standard | dynamique`). **La fiche 01 pose
     la table de correspondance unique** ; aucune fiche n'en invente une cinquième.
2. **La règle de rythme actuelle est un plancher, pas une cible** : `src/briques/composition/rythme-mesure.ts` ne
   produit qu'une réserve « À vérifier » sous 12 événements/minute ou au-delà de 4 s calmes. La référence mesurée est à
   30,7 coupes/minute. On ne touche pas ce fichier (il est allumé) : on ajoute une mesure PAR NIVEAU à côté (fiche 06).
3. **La charte interdit le bleu** (`src/briques/charte/axion-2026.ts:4` : « ni bleu, ni jaune, ni dégradé »). L'effet
   « plein écran bleu » de la référence est donc construit **aux couleurs de la charte** (noir, terracotta, ivoire) ; le
   bleu reste une décision de Williams (section E).
4. **Le zoom est plafonné à 115 %** (`realisation/index.ts:173`, ZOOM-PLAFOND-115-v21u) et le zoom lent à 3 %/s
   (`realisation/grammaire.ts`). Le « zoom d'impact » et les « 52 mouvements continus d'environ 1 s » de la référence
   tiennent DANS ces plafonds par défaut ; les dépasser est une décision de Williams.
5. **Les petits objets du plan de scènes sont bornés** (`motion/petits-objets/contrat.ts`) : 1 objet à l'écran, 60 % de
   surface au plus, 0,4 à 4 s, 4 mots au plus par texte. Les effets « plein cadre » et ceux qui ENVELOPPENT la vidéo de la
   face caméra (téléphone, éventail, cadre vertical) ne sont donc PAS des petits objets : ce sont des **écrans composés**
   (modèle existant : `motion/ecrans-couverture/ecrans-composes.ts` + `studio-rendu/compositions/commune/ecrans-couverture/*.tsx`)
   rendus par plages et recollés (modèle existant : `effets-speciaux/demande.ts`, `rendu-par-plages/index.ts`).
6. **`plan-scenes/zones.ts:9` `TRANSITIONS` ne doit jamais être allongé** (règle du dépôt). Aucune fiche ne le touche.
7. **Pas de flou de mouvement prêt à l'emploi** : `@remotion/motion-blur` n'est pas installé. On fait un flou « maison »
   par échos (copies décalées, opacités décroissantes) : zéro paquet, zéro coût.
8. Une police italique existe déjà pour le « gros mot italique » : `studio-rendu/compositions/commune/polices/InstrumentSerif-Italic.ttf`.
9. Le dossier `src/briques/rythme-video/` n'existe pas encore sur `master` : il naît avec `RYTHME-REFERENCE-v1`. Le dossier
   `src/briques/motion/logos-marques/` n'existe que sur `video/LOGOS-BASE-v1` (`donnees.ts`, 139 logos, statut `a-valider`).

---

## A. Architecture (1 page)

```
                         ┌──────────────────────────────────────────────┐
  mots calés (ms)  ───►  │  CHEF D'ORCHESTRE  src/briques/rythme-video/  │  ◄── niveau (dosage de la vidéo → fiche 01)
  durée, ratio            │  (module PUR, aucun réseau, aucune horloge)   │  ◄── profil du générateur (REFERENCE + fiche 27)
  générateur              │                                              │  ◄── interrupteur rythmeVideo.<gen> (fiche 07)
                         │  1. planificateur (REFERENCE-v1) : instants   │
                         │     de coupe calés sur les mots               │
                         │  2. courbe d'accroche (fiche 03) : densité    │
                         │     par tranche (accroche dense → régulier)   │
                         │  3. distributeur (fiche 05) : quel EFFET à    │
                         │     quel instant, anti-répétition, plafonds   │
                         │  4. placement (fiche 04) : où, en 9:16 ET 16:9│
                         └───────────────┬──────────────────────────────┘
                                         │  PlanRythme = { coupes[], poses[] }
             ┌───────────────────────────┼────────────────────────────────────┐
             ▼                           ▼                                    ▼
  COUPES & CAMÉRA                CALQUES (plan de scènes)            ENVELOPPES VIDÉO / PLEIN CADRE
  realisation/ (fiche 13)        petits objets inscrits (fiche 25)   écrans composés (fiches 12,14,15,18,21,22)
  zooms d'impact, mouvements     pastilles, emphase, listes, nuage   rendus par plages (fiche 09) puis recollés
             │                           │                                    │
             └──────────── branchement PAR GÉNÉRATEUR (fiches 29 à 37) : src/moteurs/montage-<gen>/rythme.ts ──┘
```

**Où vit chaque couche.**

- _Décider_ (pur, Studio seulement) : `src/briques/rythme-video/**`. Jamais importé par `studio-rendu/**`.
- _Dessiner_ (pur, lu par le rendu, imports RELATIFS seulement) : `src/briques/motion/**` (géométries et minutages) ;
  composants Remotion dans `studio-rendu/compositions/commune/**`.
- _Brancher_ (côté moteur) : un fichier neuf `rythme.ts` par générateur dans `src/moteurs/montage-<gen>/`, plus quelques
  lignes dans le point d'appel existant du générateur.
- _Allumer_ : `src/briques/rythme-video/reglage.ts` + `src/services/rythme-video.ts` (fiche 07), clé
  `rythmeVideo.<generateur>` **éteinte par défaut** (seul `true` allume), inventoriée une fois.

**Comment le chef d'orchestre décide.**

1. Niveau = cran de dosage de la vidéo (`commande.dosageMotion.cran`) traduit par la table de la fiche 01
   (`aucun → aucun`, `sobre → sobre`, `equilibre → standard`, `dynamique → dynamique`), borné par les niveaux permis du
   générateur (fiche 27). Pas de cran : niveau par défaut du générateur.
2. Le planificateur (REFERENCE-v1) donne les instants de coupe ; une coupe ne tombe **jamais au milieu d'un mot** (début de
   mot, ou silence ≥ 80 ms) ; aucune coupe sans frontière de mot à ± 250 ms.
3. La courbe d'accroche module la densité : plus dense au début, régulière ensuite, un peu plus calme à la fin. Tout est
   **proportionnel à la durée** (aucune durée figée) : la même règle sert de 5 s à 180 s.
4. Le distributeur pose les effets sur les instants forts (mot fort : `sous-titres/mots-importants.ts`, `estMotFort`),
   en respectant : le profil du générateur, les plafonds par minute, l'anti-répétition, la zone du visage, la bande des
   sous-titres, et le ratio (9:16 ou 16:9 : chaque effet a DEUX placements, fiche 04).
5. Sortie : un `PlanRythme` déterministe (même entrée + même graine = même sortie).

**Comment un générateur l'appelle** (dans `src/moteurs/montage-<gen>/rythme.ts`) :

```ts
const reglage = await lireReglageRythme(gen); // fiche 07 : éteint → null
if (!reglage) return ancienComportement; // ÉTEINT = sortie identique à aujourd'hui, testé
const plan = planifierRythme({
  mots,
  dureeMs,
  ratio,
  generateur: gen,
  niveau: niveauDepuisDosage(c.dosageMotion?.cran, gen),
  graine,
});
// puis : plan.coupes → realisation ; plan.poses (calques) → plan de scènes ; plan.poses (enveloppes) → rendu par plages
```

**Interrupteurs** (tous ÉTEINTS par défaut, aucun allumé par ce chantier) :

- `rythmeVideo.<generateur>` (une clé par générateur, gabarit unique, fiche 07) ;
- constantes `…_ACTIF = false` dans chaque fichier d'effet neuf (comme `ECRANS_COMPOSES_ACTIFS`, `ESCALIER_ACTIF`) ;
- capacités du catalogue de la bibliothèque en `prevu`, **jamais `permis: true`** dans les profils (fiches 24, 28).

---

## B. Matrice générateur × niveau × courte/longue × vertical/horizontal

### B.1 Cibles de rythme par niveau (la référence = « dynamique »)

| Niveau        | Coupes / min (cible, tolérance)                     | Plan médian       | Plan le plus court                 | Plan le plus long | Mouvements continus | Effets visuels (hors coupe)                     |
| ------------- | --------------------------------------------------- | ----------------- | ---------------------------------- | ----------------- | ------------------- | ----------------------------------------------- |
| **dynamique** | 30 (24 à 36)                                        | 2,0 s (1,6 à 2,4) | 0,4 s (0,2 s : 1 fois/min au plus) | 7 s               | 1 toutes les 4 s    | 1 toutes les 6 à 8 s ; plein cadre ≤ 1 / 20 s   |
| **standard**  | 18 (14 à 22)                                        | 3,0 s (2,5 à 3,5) | 0,8 s                              | 8 s               | 1 toutes les 8 s    | 1 toutes les 10 à 12 s ; plein cadre ≤ 1 / 30 s |
| **sobre**     | 10 (8 à 12, plancher actuel 12 événements/min tenu) | 5,0 s (4 à 6)     | 1,5 s                              | 10 s              | aucun               | 1 toutes les 20 s ; plein cadre ≤ 1 / 60 s      |
| **aucun**     | inchangé (comportement d'aujourd'hui)               | —                 | —                                  | —                 | —                   | aucun                                           |

### B.2 Courbe d'accroche (proportionnelle à la durée)

Mesure de référence, coupes par tranche de 30 s : 21, 16, 15, 17, 15, 12, 13, (5 sur les 12,6 s finales) → par minute :
42, 32, 30, 34, 30, 24, 26, 24 ; moyenne 30,7. D'où les **coefficients de densité** (× cible du niveau) :

| Part de la vidéo                                 | Vidéo **courte** (≤ 60 s)                               | Vidéo **longue** (60 à 180 s) |
| ------------------------------------------------ | ------------------------------------------------------- | ----------------------------- |
| Accroche                                         | premiers 25 % (≥ 3 s, ≤ 15 s) : ×1,5                    | premières 30 s : ×1,35        |
| Corps                                            | ×1,0                                                    | ×1,0 jusqu'aux 2/3            |
| Fin                                              | derniers 15 % : ×0,9 (aucune baisse sous 20 s de vidéo) | dernier tiers : ×0,8          |
| Effets « lourds » (enveloppe vidéo, plein cadre) | ≤ 1 si ≤ 15 s ; ≤ 2 si ≤ 60 s                           | plafond par minute du niveau  |
| Révélation de logo / fin logo                    | fin seulement si ≥ 8 s                                  | ouverture ET/OU fin           |

### B.3 Générateurs (niveaux permis, défaut, familles d'effets)

Familles : **T** texte (pastilles, emphase, surlignage, étapes, listes, nuage) · **C** caméra (zoom d'impact, mouvements
continus ; exige un visage filmé) · **P** plein cadre (écran icône, défilé d'étiquettes, capture sur fond flou, noir et
blanc + tampon) · **V** enveloppe vidéo (éventail, téléphone 3D, cadre vertical ; exige la vidéo de la face caméra) ·
**L** logos (révélation, cartes-logos, carrousel, rangée) · **F** fin logo + fondu au noir.

| Générateur                                   | Niveaux permis (défaut **gras**) | sobre                                            | standard                   | dynamique                                                                                    | Vertical 9:16                  | Horizontal 16:9                                              |
| -------------------------------------------- | -------------------------------- | ------------------------------------------------ | -------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------ |
| facecam                                      | sobre, **standard**, dynamique   | T, C(impact seul), F                             | T, C, P, L, F              | T, C, P, V, L, F (toutes)                                                                    | calques moitié haute, V centré | calques en bande gauche/droite du visage, V à côté du visage |
| facecam-animee                               | **dynamique** seul (dosage)      | —                                                | —                          | T hors plaquettes v4, C par `zoom-gratuit-v4` ; ni V ni P ni L (la v4 a déjà ses téléphones) | idem v4                        | idem v4                                                      |
| demo-facecam                                 | sobre, **standard**, dynamique   | T, F                                             | T, C, P(capture), L, F     | T, C, P, L, F (pas de V : écran partagé déjà)                                                | la bulle visage garde sa place | idem                                                         |
| avocat                                       | **sobre**, standard              | T (surlignage, étapes, listes), F                | T, C(impact ≤ 1 / 30 s), F | non permis                                                                                   | calques moitié haute           | bande latérale                                               |
| cas-concret                                  | **standard**, dynamique          | —                                                | T, P, L, F                 | T, P, L, F (pas de C ni V : pas de prise caméra)                                             | idem                           | idem                                                         |
| tableau-anime                                | **sobre**, standard              | T (listes, étapes), F                            | T, F                       | non permis                                                                                   | le tableau garde le cadre      | idem                                                         |
| image-video                                  | **standard**, dynamique          | —                                                | T, P, L, F                 | T, P, L, F                                                                                   | idem                           | idem                                                         |
| tutoriel-outil                               | **sobre**, standard              | T (étapes, surlignage), P(capture), L(outils), F | idem + listes              | non permis                                                                                   | l'écran filmé garde le cadre   | idem                                                         |
| neutre (podcast, createur-b, ecran-partage…) | **aucun**                        | —                                                | —                          | —                                                                                            | inchangé                       | inchangé                                                     |

Règles communes à toutes les cases : jamais sur le visage (`plan-scenes/zones.ts` `ZONE_VISAGE`), jamais dans la bande des
sous-titres (`plan-scenes-generateurs/dessin-facecam.ts` `bandeSousTitres`), jamais sous l'interface des réseaux
(`formats-facecam/zones.ts` `zoneSure`), 4:5 et 1:1 traités comme le vertical (placement le plus proche).

### B.4 Les 21 effets repérés → fiches

| #   | Effet de la référence                                                  | Existe déjà (fichier)                                                                                                        | Fiche          |
| --- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 1   | Pastille de mot fort qui monte du bas                                  | `sous-titres/pastille.ts` (pastille Axion), `titres-couverture/etapes.ts` `pastilleContexte`, `petits-objets/etiquettes.tsx` | 10             |
| 2   | Gros mot italique souligné + flèche                                    | `petits-objets/carton-magazine.tsx`, `soulignements.tsx`, `fleches.tsx`, police Instrument Serif Italic                      | 11             |
| 3   | Plein écran (bleu) + icône animée + mots en pastilles                  | `sous-titres/mode-carte.ts`, `bibliotheque-icones/IconeAnimee.tsx`                                                           | 12             |
| 4   | Zoom d'impact sur le visage                                            | `realisation/zooms.ts`, `zoom-gratuit/regles.ts` (punch-in), `camera-couverture/courbes-camera.ts`                           | 13             |
| 5   | Éventail de 2 à 4 cartes vidéo verticales + flou de mouvement          | `ecrans-couverture/carte-video.ts` (une carte)                                                                               | 08, 14         |
| 6   | Pile de pastilles en escalier                                          | `sous-titres/escalier.ts` (géométrie, éteinte)                                                                               | 10             |
| 7   | Révélation de logo (cube, lettres ; aussi en fin)                      | `petits-objets/objet-tourne.tsx` (icônes seules), `logos-marques/donnees.ts`                                                 | 16             |
| 8   | Téléphone 3D (face cam dans l'écran, inclinaison, bascule, suite/pile) | `ecrans-composes.ts` `geometrieTelephoneRecadre` + `TelephoneRecadre.tsx`, `petits-objets/fenetre-inclinee.ts`               | 15             |
| 9   | Face cam dans un cadre vertical sur fond sombre                        | `carte-video.ts` + `CarteVideoArrondie.tsx`                                                                                  | 15             |
| 10  | Carte-logo qui tourne avec flou puis éventail                          | —                                                                                                                            | 17             |
| 11  | Rangée de logos ronds un par un                                        | fiche lancée `LOGOS-ANIMATIONS-v1` (« un-par-un »)                                                                           | branchement 27 |
| 12  | Carrousel de cartes-logos entrant par la droite avec flou              | —                                                                                                                            | 17             |
| 13  | Capture d'écran / fiche d'avis sur fond flou                           | `habillage-commun/fond-flou-carte.ts`, `avis-client/geometrie-avis.ts` + `CarteAvisClient.tsx`                               | 18             |
| 14  | Nuage de petits papiers de texte                                       | `petits-objets/post-it.tsx`, `papier-decoupe.ts`                                                                             | 19             |
| 15  | Liste qui se construit (3 options)                                     | `petits-objets/cartes.tsx`, `motion/disposition-liste.ts`                                                                    | 20             |
| 16  | Noir et blanc + mème « échec »                                         | `habillage-commun/noir-blanc.ts`, `composition/plages-noir-blanc.ts`, tampon de `etiquettes.tsx`                             | 21             |
| 17  | Défilé de cartes verticales + étiquettes inclinées                     | `ecrans-composes.ts` `geometrieFil` + `FilSocialGenerique.tsx`, `MurDefilant.tsx`                                            | 22             |
| 18  | Surlignage d'un groupe de mots                                         | `petits-objets/soulignements.tsx` `OBJET_SURLIGNEUR`, `sous-titres/marqueur.ts`                                              | 11             |
| 19  | Titres « étape N » avec fond flou                                      | `titres-couverture/etapes.ts`, `fond-etape.ts`, `EtapeMontante.tsx` — **complet, à brancher**                                | 02, 27         |
| 20  | Liste en cascade                                                       | idem 15                                                                                                                      | 20             |
| 21  | Fin : logo qui se construit puis fondu au noir                         | `studio-rendu/compositions/commune/fin/*`, `composition/fin-propre.ts` (son)                                                 | 23             |

---

## C. Liste des fiches (ordre de dépendances)

**Règles communes à TOUTES les fiches** (rappelées en une ligne dans chaque consigne) :

- PUR : aucun réseau, aucune horloge, aucun `Math.random` ; le hasard vient d'une graine (`petits-objets/graine.ts`).
- Fichiers sous `src/briques/motion/**` : **imports RELATIFS seulement** (lus par le rendu), jamais `@/`.
- Fichiers sous `src/briques/rythme-video/**` : jamais importés par `studio-rendu/**`.
- Tout interrupteur neuf ÉTEINT (`false`) ; seul `true` exact allume.
- Ne jamais toucher : `VideoAnimeeV4.tsx`, `motion-v4/communs/briques-v4.tsx`, `src/services/reglages.ts`,
  `src/services/travaux.ts`, `src/moteurs/contrat.ts`, `src/services/monteur-facecam.ts`, `src/services/fabrication.ts`
  (sauf lignes 363-365), `src/components/ui/**`, `.github/**`, `deploiement/**`, `outils/gardes/**`,
  `scripts/echecs-connus.json`, `plan-scenes/zones.ts` (`TRANSITIONS`), `composition/rythme-mesure.ts`, `src/briques/rythme-video/index.ts` et les fichiers de `RYTHME-REFERENCE-v1`, `logos-marques/donnees.ts`.
- Chaque effet est testé en **1080×1920 (9:16) ET 1920×1080 (16:9)**, sur une durée courte (≤ 2 s) et longue.
- Vérification : `pnpm exec vitest run <tests de la fiche>` puis `pnpm exec tsc --noEmit` ; si la fiche touche
  `studio-rendu/**`, aussi `pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit`.

Préalables hors plan (déjà lancés, **à fusionner avant** les fiches qui en dépendent) : `RYTHME-REFERENCE-v1`,
`LOGOS-BASE-v1`, `LOGOS-ANIMATIONS-v1`.

Lots de départ (aucun fichier commun à l'intérieur d'un lot) :

- **Lot 1** : 01, 03, 04, 06, 08, 10, 11, 13, 19, 20, 21, 23
- **Lot 2** : 02, 05, 07, 09, 12, 14, 15, 18, 22
- **Lot 3** : 16, 17, 24, 25, 26, 27
- **Lot 4** : 28, 29, 31, 32, 33, 34, 35, 36, 37
- **Lot 5** : 30, 38, 39

---

### Socle du chef d'orchestre

#### 01 · `rythme-contrat-effets-v1` — Contrat des effets et table des niveaux

- **Autorisés** : `src/briques/rythme-video/effets/contrat.ts` (neuf), `src/briques/rythme-video/correspondances.ts` (neuf),
  `tests/briques/rythme-video/contrat-effets.test.ts` (neuf).
- **Interdits** : tous les fichiers de `RYTHME-REFERENCE-v1`, `dosage-motion/**`, `realisation/**`, `intensite/**`.
- **Existe** : échelles `DosageMotion`, `Rythme` (realisation), `NiveauIntensite` ; niveaux de REFERENCE.
- **Réussite** : type `DescripteurEffet` { `id` (kebab), `famille` (T|C|P|V|L|F), `portee` (`coupe`|`camera`|`calque`|`plein-cadre`|`enveloppe-video`), `dureeMs` {min,max}, `ratios` (liste parmi 9:16, 4:5, 1:1, 16:9), `exigeVisage`, `exigeVideoFacecam`, `exigeMotFort`, `motsMax`, `etat` (`pret`|`a-venir`), `source` (chemin) } ; type `PoseEffet` { effetId, debutMs, finMs, motIndex, zone } ; type `InstantRythme` { tMs, motIndex, force: `coupe`|`accent` } ; `niveauDepuisDosage(cran, gen)` total (jamais d'exception, inconnu → défaut) ; `versRythmeRealisation(niveau)` (`standard → equilibre`) ; `versNiveauIntensite(niveau)` (`dynamique → tres-dynamique`) ; table exhaustive testée sur les 4 crans × 3 échelles.
- **Tests** : `tests/briques/rythme-video/contrat-effets.test.ts`.
- **Taille** : petite (2 fichiers). **Dépend de** : REFERENCE-v1 fusionnée. **Parallèle avec** : 03, 04, 06, 08, effets.

#### 02 · `rythme-catalogue-effets-v1` — Catalogue des 21 effets et des effets existants

- **Autorisés** : `src/briques/rythme-video/effets/catalogue.ts` (neuf), `tests/briques/rythme-video/catalogue-effets.test.ts`.
- **Existe** : chemins de B.4.
- **Réussite** : `CATALOGUE_EFFETS_RYTHME` liste les 21 effets de B.4 (ids : `pastille-montante`, `pile-pastilles`, `mot-emphase`, `surlignage-groupe`, `plein-ecran-icone`, `zoom-impact`, `mouvement-continu`, `eventail-cartes`, `telephone-3d`, `cadre-vertical`, `revelation-logo`, `carte-logo-tournante`, `carrousel-logos`, `rangee-logos`, `capture-fond-flou`, `nuage-papiers`, `liste-construite`, `liste-cascade`, `noir-blanc-tampon`, `defile-etiquettes`, `etape-fond-flou`, `fin-logo-noir`) + `coupe-franche` ; `etat: "pret"` seulement pour `etape-fond-flou` et `coupe-franche`, les autres `a-venir` ; chaque `source` est un chemin qui existe OU est listé comme fichier autorisé d'une fiche de ce plan ; ids uniques ; chaque effet déclare au moins 9:16 et 16:9.
- **Taille** : petite. **Dépend de** : 01. **Parallèle avec** : 05, 07, effets.

#### 03 · `rythme-courbe-accroche-v1` — Densité accroche → régulier → fin

- **Autorisés** : `src/briques/rythme-video/courbe-accroche.ts` (neuf), `tests/briques/rythme-video/courbe-accroche.test.ts`.
- **Réussite** : `densiteA(tMs, dureeMs, niveau)` → coefficient selon B.2 (courte ≤ 60 s / longue) ; `cibleCoupesParTranche(dureeMs, niveau)` ; aucune durée figée (testé à 5, 15, 30, 60, 90, 180 s) ; somme des coupes visées sur 222,6 s en dynamique = 114 ± 15 % ; tranche 1 ≥ 1,3 × moyenne ; dernier tiers ≤ 0,85 × moyenne (longue) ; sous 20 s, aucune baisse de fin ; continu (pas de saut > 0,2 entre deux tranches voisines lissées).
- **Taille** : petite. **Dépend de** : 01. **Parallèle avec** : 04, 06.

#### 04 · `rythme-placement-formats-v1` — Où poser chaque portée, en 9:16 ET en 16:9

- **Autorisés** : `src/briques/rythme-video/placement.ts` (neuf), `tests/briques/rythme-video/placement.test.ts`.
- **Existe (à lire, ne pas modifier)** : `formats-facecam/zones.ts` (`zoneSure`, `rectangleSur`, `seRecouvrent`), `plan-scenes/zones.ts` (`ZONE_VISAGE`), `plan-scenes-generateurs/dessin-facecam.ts` (`bandeSousTitres`).
- **Réussite** : `placer(portee, ratio, { visage?, sousTitresCentrePct? })` → rectangle en % ; en 9:16 les calques vont en moitié haute hors visage ; en 16:9 dans la bande gauche OU droite du visage ; aucun rectangle ne recouvre le visage ni la bande des sous-titres, tous dans la zone sûre ; `plein-cadre` et `enveloppe-video` rendent la zone sûre entière ; 4:5 et 1:1 testés ; ne lève jamais.
- **Taille** : petite. **Dépend de** : 01. **Parallèle avec** : 03, 05, 06.

#### 05 · `rythme-distributeur-v1` — Quel effet à quel instant

- **Autorisés** : `src/briques/rythme-video/distributeur.ts` (neuf), `tests/briques/rythme-video/distributeur.test.ts`.
- **Existe** : planificateur de REFERENCE (instants), `sous-titres/mots-importants.ts` (`estMotFort`), `intensite/orchestrateur.ts` (modèle de priorités).
- **Réussite** : `distribuerEffets({ instants, mots, dureeMs, niveau, ratio, permis, catalogue, graine })` → `PoseEffet[]` triées ; respect des densités de B.1 ; effet `exigeMotFort` posé seulement sur un mot fort ; jamais deux fois le même effet à moins de 20 s ; plein cadre et enveloppe-video : plafonds de B.1/B.2 ; aucun chevauchement de deux poses `calque` ni de deux poses `plein-cadre` ; chaque pose commence au début d'un mot ; effets `a-venir` ou non permis jamais posés ; liste `permis` vide → `[]` ; même graine → même sortie ; une petite fonction `depuisPlanificateur()` adapte la sortie de REFERENCE vers `InstantRythme[]`.
- **Taille** : petite. **Dépend de** : 01, 02, 03. **Parallèle avec** : 04, 07.

#### 06 · `rythme-mesure-niveaux-v1` — Mesurer le rythme par niveau (réserves seulement)

- **Autorisés** : `src/briques/composition/rythme-mesure-niveaux.ts` (neuf), `tests/briques/composition/rythme-mesure-niveaux.test.ts`.
- **Interdit** : `src/briques/composition/rythme-mesure.ts` (allumé, intouché).
- **Réussite** : `mesurerRythmeNiveau(instantsCoupesMs, dureeMs, niveau)` → { coupesParMinute, planMedianS, planMinS, planMaxS, parTranche30s[], reserves[] } ; réserves « À vérifier » (jamais bloquantes) hors tolérances de B.1 ; sur la série de référence (114 coupes, 222,6 s, tranches 21,16,15,17,15,12,13,5) → 30,7/min, aucune réserve en dynamique, réserve « trop rapide » en sobre ; entrée vide → réserve, pas d'exception.
- **Taille** : petite. **Dépend de** : 01. **Parallèle avec** : 03, 04, 05.

#### 07 · `rythme-interrupteurs-v1` — Interrupteur `rythmeVideo.<générateur>` (éteint)

- **Autorisés** : `src/briques/rythme-video/reglage.ts` (neuf), `src/services/rythme-video.ts` (neuf),
  `tests/usine/inventaire/habillage-et-briques.test.ts` (ajout d'UN gabarit), `tests/briques/rythme-video/reglage.test.ts`.
- **Interdit** : `src/services/reglages.ts`.
- **Réussite** : `cleReglageRythme(gen)` = `` `rythmeVideo.${gen}` `` ; `reglageRythme(lire, gen)` → `null` sauf si la valeur lue est `true` exact ou `{ actif: true, niveau? }` ; lecture en échec → `null` ; le service appelle `lireParametre(cleReglageRythme(gen), false)` ; le gabarit `rythmeVideo.*` est inscrit `eteint` dans l'inventaire avec son motif ; `pnpm exec vitest run tests/usine/inventaire/habillage-et-briques.test.ts` vert (il rejoue l'inventaire entier).
- **Taille** : petite. **Dépend de** : 01. **Parallèle avec** : 02, 05 (seule fiche qui touche l'inventaire).

#### 08 · `effets-flou-mouvement-v1` — Flou de mouvement maison (échos)

- **Autorisés** : `src/briques/motion/camera-couverture/flou-mouvement.ts` (neuf), `studio-rendu/compositions/commune/ecrans-couverture/FlouMouvement.tsx` (neuf), `tests/briques/motion/flou-mouvement.test.ts`.
- **Réussite** : `echosDeMouvement(positionA: (t) => {x,y,rot}, t, ips, { echos ≤ 5, flouMaxPx ≤ 12 })` → liste d'échos { dx, dy, drot, opacite } ; vitesse nulle → un seul écho opacité 1 ; opacités décroissantes, somme ≤ 1,6 ; décalage proportionnel à la vitesse, borné ; identique en 9:16 et 16:9 à échelle de la toile ; le composant enveloppe ses enfants et les répète selon les échos ; `FLOU_MOUVEMENT_ACTIF = false`.
- **Taille** : petite. **Dépend de** : —. **Parallèle avec** : tout le lot 1.

#### 09 · `effets-enveloppe-video-v1` — Plages à rendre pour les effets qui enveloppent la vidéo

- **Autorisés** : `src/briques/rythme-video/enveloppe-video.ts` (neuf), `tests/briques/rythme-video/enveloppe-video.test.ts`.
- **Existe (modèles à lire)** : `effets-speciaux/demande.ts`, `rendu-par-plages/index.ts`.
- **Réussite** : `plagesEnveloppe(poses, { ips: 25, dureeImages })` → plages d'images {debut, fin, effetId, composition} pour les poses de portée `enveloppe-video` ou `plein-cadre` ; plages fusionnées si écart < 3 images ; bornées à la vidéo ; jamais sur les 0,8 premières s ni la dernière s (comme `zoom-gratuit/regles.ts`) ; part totale > 60 % → mode `entier` ; aucune pose → `{ mode: "aucun" }`.
- **Taille** : petite. **Dépend de** : 01. **Parallèle avec** : 02, 05, 07.

### Effets (une fiche = un auteur ; chaque fiche pose son fichier pur, son composant, ses tests)

#### 10 · `effet-pastilles-mot-v1` — Pastille qui monte du bas + pile en escalier (#1, #6)

- **Autorisés** : `src/briques/motion/texte-effets/pastille-montante.ts` (neuf), `studio-rendu/compositions/commune/texte-effets/PastilleMontante.tsx` (neuf), `studio-rendu/compositions/commune/texte-effets/PilePastilles.tsx` (neuf), `tests/briques/texte-effets/pastille-montante.test.ts`.
- **Interdits** : `sous-titres/escalier.ts`, `sous-titres/pastille.ts` (lus, importés seulement).
- **Existe** : `geometrieEscalier` (2 à 6 lignes), `pastilleContexte`, charte `PALETTE`.
- **Réussite** : `pastilleAuTemps(image, ips, { debutImage, dureeImages })` → { y décalé du bas vers 0 en 0,3 s avec léger dépassement ≤ 6 %, echelle, opacite } ; `pileAuTemps(lignes, instantsMots, …)` : chaque marche apparaît au début du mot qui la dit ; 1 à 4 mots par pastille ; pastille entièrement dans la zone utile en 9:16 et 16:9 ; durée calée sur les mots (aucune constante de tenue) ; `PASTILLES_MOT_ACTIF = false`.
- **Taille** : petite (3 fichiers). **Dépend de** : —. **Parallèle avec** : lot 1.

#### 11 · `effet-mot-emphase-v1` — Gros mot italique souligné + flèche ; surlignage d'un groupe (#2, #18)

- **Autorisés** : `src/briques/motion/texte-effets/mot-emphase.ts` (neuf), `studio-rendu/compositions/commune/texte-effets/MotEmphase.tsx` (neuf), `tests/briques/texte-effets/mot-emphase.test.ts`.
- **Existe** : `petits-objets/soulignements.tsx` (dont `OBJET_SURLIGNEUR`), `petits-objets/fleches.tsx`, `TraceSvg.tsx`, police `InstrumentSerif-Italic.ttf`.
- **Réussite** : chorégraphie pure `emphaseAuTemps(image, ips, { mot, debutMot, finMot })` → phases mot (0 → 0,25 s), soulignement tracé (0,25 → 0,5 s), flèche (0,4 → 0,7 s), tenue jusqu'à la fin du mot + 0,4 s ; `surlignageGroupe(boitesMots, …)` → bandes par ligne, balayées dans l'ordre des mots ; un seul mot (≤ 14 lettres) pour l'emphase ; taille du mot ≤ 70 % de la largeur utile en 9:16 et en 16:9 ; flèche jamais vers le visage ; ton par `couleurDuTon` (jamais une couleur en dur) ; `MOT_EMPHASE_ACTIF = false`.
- **Taille** : petite. **Dépend de** : —. **Parallèle avec** : lot 1.

#### 12 · `effet-plein-ecran-icone-v1` — Plein cadre aux couleurs de la charte + icône animée + mots en pastilles (#3)

- **Autorisés** : `src/briques/motion/ecrans-couverture/plein-ecran-icone.ts` (neuf), `studio-rendu/compositions/commune/ecrans-couverture/PleinEcranIcone.tsx` (neuf), `tests/briques/motion/plein-ecran-icone.test.ts`.
- **Existe** : `IconeAnimee.tsx`, `icones-objets.ts` (rôle → icône), `sous-titres/mode-carte.ts`, `fonds.tsx`.
- **Réussite** : fond `noir` ou `terracotta` (charte ; **aucun bleu**, constante `FOND_PLEIN_ECRAN` documentée « bleu = décision Williams ») ; icône centrée (≤ 30 % de la petite dimension) ; 1 à 3 pastilles de mots dits, chacune au début de son mot ; entrée 8 à 10 images, sortie 6 ; disposition en colonne (9:16) ou en ligne (16:9) ; texte jamais en terracotta sur noir ; contraste testé ; `PLEIN_ECRAN_ICONE_ACTIF = false`.
- **Taille** : petite. **Dépend de** : 08 (sortie avec échos facultative). **Parallèle avec** : lot 2.

#### 13 · `camera-impact-mouvements-v1` — Zoom d'impact et mouvements continus calés sur les mots (#4)

- **Autorisés** : `src/briques/realisation/zooms-impact.ts` (neuf), `src/briques/realisation/mouvements-continus.ts` (neuf), `tests/briques/realisation/camera-rythme.test.ts` (neuf).
- **Interdits** : `realisation/index.ts`, `realisation/grammaire.ts`, `realisation/zooms.ts` (lus seulement).
- **Existe** : `appliquerZooms`/`ZoomDemande`, `ZOOM_TAILLE` 115, `GRAMMAIRE_MONTAGE` (punch-in 0 image, zoom lent ≤ 3 %/s), `courbes-camera.ts`.
- **Réussite** : `zoomsImpact(motsForts, niveau, dureeSec)` → `ZoomDemande[]` (taille 115, jamais au-delà ; ≥ `ZOOM_MIN_SEC` ; jamais deux de suite ; densité de B.1) ; `mouvementsContinus(plans, niveau)` → mouvements { debutSec, finSec ≈ 1 s, de 100 → ≤ 103 % } respectant `zoomLentPctParSecMax` ; `verifierGrammaire` ne rend aucun écart sur les sorties ; sobre → aucun mouvement ; résultats valables pour ratio 9/16 et 16/9.
- **Taille** : petite. **Dépend de** : 01. **Parallèle avec** : lot 1.

#### 14 · `effet-eventail-cartes-v1` — Éventail de 2 à 4 cartes vidéo verticales avec flou (#5)

- **Autorisés** : `src/briques/motion/ecrans-couverture/eventail-cartes.ts` (neuf), `studio-rendu/compositions/commune/ecrans-couverture/EventailCartes.tsx` (neuf), `tests/briques/motion/eventail-cartes.test.ts`.
- **Existe** : `carte-video.ts` (`geometrieCarteVideo`, `RAYON_CARTE`), `flou-mouvement.ts` (fiche 08).
- **Réussite** : `geometrieEventail({ largeur, hauteur, cartes: 2..4, t })` → cartes 9:16 arrondies, angles symétriques ≤ 12°, chevauchement 20 à 35 %, ouverture en 0,4 s carte après carte (décalage 3 images), échos de flou pendant l'ouverture seulement ; tout dans la zone sûre en 9:16 ET 16:9 ; la face caméra reste visible derrière (surface ≤ 70 % en 16:9, ≤ 85 % en 9:16) ; sources vidéo muettes, adresse absente → carte vide sans erreur ; `EVENTAIL_CARTES_ACTIF = false`.
- **Taille** : petite. **Dépend de** : 08. **Parallèle avec** : lot 2.

#### 15 · `effet-telephone-3d-v1` — Téléphone 3D (inclinaison, bascule, suite, pile) + cadre vertical sur fond sombre (#8, #9)

- **Autorisés** : `src/briques/motion/ecrans-couverture/telephone-3d.ts` (neuf), `studio-rendu/compositions/commune/ecrans-couverture/TelephoneTroisD.tsx` (neuf), `studio-rendu/compositions/commune/ecrans-couverture/CadreVerticalSombre.tsx` (neuf), `tests/briques/motion/telephone-3d.test.ts`.
- **Interdits** : `ecrans-composes.ts`, `TelephoneRecadre.tsx`, `fenetre-inclinee.ts` (importés seulement).
- **Existe** : `geometrieTelephoneRecadre`, `angleFenetre`/`styleInclinaison` (CSS 3D, sans moteur 3D), `geometrieCarteVideo`.
- **Réussite** : `telephoneAuTemps(t, { mode: "incline"|"bascule"|"suite"|"pile", n: 1..3 })` → { rotateX, rotateY, rotateZ, echelle, translation } par téléphone ; inclinaison ≤ 20°, bascule ≤ 35° (constante `BASCULE_MAX_DEG`, au-delà = décision Williams), redressement final à 0° ; « suite » : un téléphone chasse l'autre ; « pile » : décalage 6 % ; CSS `perspective` seulement ; cadre vertical : carte 9:16 sur fond `noir` en 16:9, carte 4:5 sur fond noir en 9:16 ; dans la zone sûre aux deux formats ; `TELEPHONE_3D_ACTIF = false`.
- **Taille** : petite (3 fichiers). **Dépend de** : 08. **Parallèle avec** : lot 2.

#### 16 · `logo-revelation-v1` — Révélation de logo : cube qui tourne, lettres qui arrivent (#7)

- **Autorisés** : `src/briques/motion/logos-marques/revelation.ts` (neuf), `studio-rendu/compositions/commune/logos/RevelationLogo.tsx` (neuf), `tests/briques/motion/logos-revelation.test.ts`.
- **Interdits** : `logos-marques/donnees.ts`, fichiers de `LOGOS-ANIMATIONS-v1`.
- **Existe** : `LOGOS_MARQUES` (139 tracés, CC0), animations de LOGOS-ANIMATIONS-v1, `objet-tourne.tsx` (modèle d'angle rotateY).
- **Réussite** : `cubeAuTemps(t)` (4 faces, rotateY par quarts, arrêt net sur la face logo) ; `lettresAuTemps(nom, t)` (une lettre toutes les 2 images, montée + fondu) ; refuse un logo de statut `a-valider` sauf option `apercu: true` (planches) ; logo inconnu → repli texte seul ; taille ≤ 40 % de la petite dimension en 9:16 et 16:9 ; `REVELATION_LOGO_ACTIF = false`.
- **Taille** : petite. **Dépend de** : LOGOS-BASE-v1, LOGOS-ANIMATIONS-v1. **Parallèle avec** : lot 3.

#### 17 · `logo-cartes-carrousel-v1` — Carte-logo qui tourne avec flou puis éventail ; carrousel entrant par la droite (#10, #12)

- **Autorisés** : `src/briques/motion/logos-marques/cartes-logo.ts` (neuf), `studio-rendu/compositions/commune/logos/CartesLogo.tsx` (neuf), `tests/briques/motion/logos-cartes.test.ts`.
- **Existe** : `eventail-cartes.ts` (fiche 14), `flou-mouvement.ts` (fiche 08), `LOGOS_MARQUES`.
- **Réussite** : `carteLogoTournante(t)` (rotateY 0 → 360° en 0,5 s avec échos, puis ouverture en éventail via `geometrieEventail`) ; `carrouselLogos(n: 2..6, t, ratio)` (entrée par la droite, une carte toutes les 4 images, échos horizontaux, arrêt aligné) ; une carte = un logo + son nom ; 16:9 : rangée ; 9:16 : 2 rangées si n > 3 ; zone sûre respectée ; même règle de statut que 16 ; `CARTES_LOGO_ACTIF = false`.
- **Taille** : petite. **Dépend de** : 08, 14, LOGOS-ANIMATIONS-v1. **Parallèle avec** : 16, 24, 25, 26, 27.

#### 18 · `effet-capture-fond-flou-v1` — Capture d'écran ou fiche d'avis sur fond flou (#13)

- **Autorisés** : `src/briques/motion/ecrans-couverture/capture-sur-flou.ts` (neuf), `studio-rendu/compositions/commune/ecrans-couverture/CaptureSurFlou.tsx` (neuf), `tests/briques/motion/capture-sur-flou.test.ts`.
- **Existe** : `fond-flou-carte.ts` (fenêtres de flou), `avis-client/geometrie-avis.ts` + `CarteAvisClient.tsx` (à réutiliser tel quel pour l'avis).
- **Réussite** : `captureSurFlou({ largeur, hauteur, ratioCapture, t })` → carte (≤ 80 % de la largeur en 16:9, ≤ 90 % en 9:16), ombre portée en 2e forme (pas de filtre), entrée échelle 0,92 → 1 ; fond : flou ≤ 12 px + assombrissement des valeurs de `fond-flou-carte.ts` ; la capture vient de l'appelant (aucune adresse inventée, `source-saisie`) ; absente → rien ; avis : délègue à `CarteAvisClient` ; `CAPTURE_FOND_FLOU_ACTIF = false`.
- **Taille** : petite. **Dépend de** : —. **Parallèle avec** : lot 2.

#### 19 · `objet-nuage-papiers-v1` — Nuage de petits papiers de texte (#14)

- **Autorisés** : `src/briques/motion/petits-objets/nuage-papiers.tsx` (neuf), `tests/briques/motion/nuage-papiers.test.ts`.
- **Existe** : `post-it.tsx`, `papier-decoupe.ts` (bord déchiré), `graine.ts`, `contrat.ts` (`DefinitionObjet`).
- **Réussite** : `OBJET_NUAGE_PAPIERS` (id `objet-nuage-papiers`, famille `etiquette`, capacité `objet.etiquette`, `donnees: "mots-dits"`) : 3 à 6 papiers, ≤ 4 mots chacun, positions et angles (≤ 8°) tirés de la graine, sans se recouvrir de plus de 15 %, apparition l'un après l'autre (3 images) ; `verifierDefinition` → `ok` ; surface ≤ 0,6 ; durée 0,4 à 4 s ; boîte valable en 9:16 et 16:9 ; non inscrit (fiche 25).
- **Taille** : petite. **Dépend de** : —. **Parallèle avec** : lot 1.

#### 20 · `objet-liste-cascade-v1` — Liste qui se construit (3 options) et liste en cascade (#15, #20)

- **Autorisés** : `src/briques/motion/petits-objets/liste-cascade.tsx` (neuf), `tests/briques/motion/liste-cascade.test.ts`.
- **Existe** : `cartes.tsx` (cartes à coche empilées), `disposition-liste.ts`, `schema-flux.tsx` (cascade par `phaseObjet`).
- **Réussite** : `OBJET_LISTE_CASCADE` (capacité `objet.cartes`) avec `mode: "construite" | "cascade"` ; 2 à 5 lignes, ≤ 4 mots chacune ; chaque ligne entre au DÉBUT du mot qui la dit (instants passés en paramètres, pas de durée figée) ; `construite` : la ligne choisie se marque à la fin ; `cascade` : descente décalée de 3 images ; colonne en 9:16, colonne ou 2 colonnes en 16:9 si ≥ 4 lignes ; `verifierDefinition` → `ok` ; non inscrit.
- **Taille** : petite. **Dépend de** : —. **Parallèle avec** : lot 1.

#### 21 · `effet-noir-blanc-tampon-v1` — Noir et blanc + tampon d'échec (#16)

- **Autorisés** : `src/briques/motion/petits-objets/tampon-echec.tsx` (neuf), `src/briques/composition/noir-blanc-tampon.ts` (neuf), `tests/briques/composition/noir-blanc-tampon.test.ts`.
- **Interdits** : `habillage-commun/noir-blanc.ts`, `composition/plages-noir-blanc.ts` (importés seulement).
- **Existe** : `plagesNoirBlancDesFaits` (plages 1 à 4 s, 2 au plus, éteint), `normaliserPlagesNoirBlanc`, tampon de `etiquettes.tsx`.
- **Réussite** : `tamponsDesPlages(plages, mots)` → un tampon par plage, posé 0,2 s après le début ; texte en LISTE FERMÉE maison (`TEXTES_TAMPON_ECHEC` = « Raté », « Perdu », « Échec », « Game over » **exclu**) ; **aucune reprise du visuel « Wasted » d'un jeu existant** (ni police, ni bandeau, ni mot) ; tampon incliné ≤ 10°, frappe échelle 1,4 → 1 en 3 images ; centré hors visage en 9:16 et 16:9 ; sans plage → aucun tampon ; `NOIR_BLANC_TAMPON_ACTIF = false`.
- **Taille** : petite. **Dépend de** : —. **Parallèle avec** : lot 1.

#### 22 · `effet-defile-etiquettes-v1` — Défilé de cartes verticales avec étiquettes inclinées (#17)

- **Autorisés** : `src/briques/motion/ecrans-couverture/defile-etiquettes.ts` (neuf), `studio-rendu/compositions/commune/ecrans-couverture/DefileEtiquettes.tsx` (neuf), `tests/briques/motion/defile-etiquettes.test.ts`.
- **Existe** : `geometrieFil` (cartes défilantes), `MurDefilant.tsx`, `textes-generiques.ts` (garde des textes : aucune marque, aucun pseudo).
- **Réussite** : cartes 9:16 qui défilent (vitesse constante, aucune saccade), une étiquette par carte (≤ 3 mots, inclinée −8° à +8° selon la graine) qui tombe 4 images après l'entrée de sa carte ; étiquettes passées par la garde `textes-generiques.ts` ; rangée horizontale en 16:9, colonne en 9:16 ; 2 à 6 cartes ; vidéos absentes → cartes neutres ; `DEFILE_ETIQUETTES_ACTIF = false`.
- **Taille** : petite. **Dépend de** : 08 (facultatif). **Parallèle avec** : lot 2.

#### 23 · `fin-logo-noir-v1` — Fin : le logo Axion se construit puis fondu au noir (#21)

- **Autorisés** : `studio-rendu/compositions/commune/fin/logo-construit.ts` (neuf), `studio-rendu/compositions/commune/fin/FinLogoNoir.tsx` (neuf), `tests/briques/fins/fin-logo-noir.test.ts`.
- **Interdits** : `fin/plan.ts`, `fin/Fin.tsx`, `fin/CarteFinAxion.tsx` ; `MentionIA.tsx`.
- **Existe** : `CarteFinAxion.tsx`, `logo-axion-fond-sombre.png`, `composition/fin-propre.ts` (fondu du son).
- **Réussite** : `finLogoAuTemps(t, dureeMs)` → phases : révélation du logo par masque (0 → 40 %), tenue (40 → 75 %), fondu au noir (75 → 100 %) ; durée prise de l'appelant, bornée 1,5 à 4 s ; logo ≤ 35 % de la petite dimension, centré en 9:16 et 16:9 ; dernière image = noir complet (`#000`) ; rien dans la bande des sous-titres ; `FIN_LOGO_NOIR_ACTIF = false`.
- **Taille** : petite. **Dépend de** : —. **Parallèle avec** : lot 1.

### Inscriptions (fichiers partagés : une seule fiche à la fois par fichier)

#### 24 · `inscription-capacites-v4-v1` — Capacités du catalogue de la bibliothèque

- **Autorisés** : `src/briques/bibliotheque-video/noms.ts`, `src/briques/bibliotheque-video/catalogue/effets-v4.ts` (neuf), `src/briques/bibliotheque-video/catalogue/index.ts`, `tests/bibliotheque-video/catalogue-effets-v4.test.ts` (neuf).
- **Réussite** : une capacité par effet de la fiche 02 (préfixe `effet.`), toutes `etat: "prevu"` ; `CATALOGUE_CAPACITES` les contient ; aucun profil ne les permet ; ids uniques dans tout le catalogue ; tests existants de `tests/bibliotheque-video/` verts.
- **Taille** : petite. **Dépend de** : 02. **Parallèle avec** : 25, 26, 27.

#### 25 · `inscription-objets-plan-v1` — Inscrire nuage, listes et tampon au plan de scènes (porte fermée)

- **Autorisés** : `src/briques/plan-scenes/briques/objets-inscrits.ts`, `tests/briques/plan-scenes-objets/objets-v4-inscrits.test.ts` (neuf).
- **Réussite** : `OBJET_NUAGE_PAPIERS`, `OBJET_LISTE_CASCADE`, objet tampon de la fiche 21 ajoutés à `OBJETS_PLAN_SCENES` ; porte fermée : avec `objetsPermis` vide, la consigne et un plan d'exemple sont identiques avant/après (empreinte égale) ; imports relatifs seulement.
- **Taille** : petite. **Dépend de** : 19, 20, 21. **Parallèle avec** : 24, 26, 27.

#### 26 · `inscription-compositions-v1` — Planches Remotion 9:16 et 16:9 de tous les effets

- **Autorisés** : `studio-rendu/compositions/commune/effets-v4/Compositions.tsx` (neuf), `studio-rendu/compositions/commune/effets-v4/exemples.ts` (neuf), `studio-rendu/compositions/Racine.tsx` (une ligne d'import + une balise).
- **Réussite** : pour chaque composant des fiches 08, 10-12, 14-18, 22, 23 : DEUX compositions (`<Nom>-9x16` 1080×1920 et `<Nom>-16x9` 1920×1080, 25 i/s) avec des exemples sans marque réelle (sauf logos en `apercu`) ; ids uniques ; `pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit` vert.
- **Taille** : petite. **Dépend de** : 10, 11, 12, 14, 15, 16, 17, 18, 22, 23. **Parallèle avec** : 24, 25, 27.

#### 27 · `rythme-effets-par-generateur-v1` — Effets et niveaux permis par générateur (matrice B.3)

- **Autorisés** : `src/briques/rythme-video/effets/par-generateur.ts` (neuf), `tests/briques/rythme-video/par-generateur.test.ts`.
- **Interdits** : profil de REFERENCE (lu, non modifié).
- **Réussite** : `EFFETS_PAR_GENERATEUR[gen][niveau]` = liste d'ids conforme à B.3 pour les 9 générateurs ; `niveauxPermis(gen)`, `niveauParDefaut(gen)` conformes à B.3 et cohérents avec `dosage-motion/crans.ts` (`CRANS_PERMIS`, `DOSAGE_DEFAUT_CODE`) ; `neutre` et tout générateur inconnu → aucun effet ; `etape-fond-flou` et `rangee-logos` (LOGOS-ANIMATIONS) présents là où B.3 le dit ; facecam-animee sans V, P, L.
- **Taille** : petite. **Dépend de** : 02. **Parallèle avec** : 24, 25, 26.

#### 28 · `profils-permissions-v4-v1` — Permissions `false` dans les 8 profils

- **Autorisés** : `src/briques/bibliotheque-video/profils/{facecam,facecam-animee,demo-facecam,avocat,cas-concret,tableau-anime,image-video,tutoriel-outil}.ts`, `tests/bibliotheque-video/profils-effets-v4.test.ts` (neuf).
- **Réussite** : chaque profil liste les capacités `effet.*` que la matrice B.3 lui ouvre, **toutes `permis: false`**, `decision: "Allumage Williams (PLAN-EFFETS-V4)"` ; aucune autre ligne modifiée ; `profilNeutre` inchangé ; tests des profils existants verts.
- **Taille** : moyenne (données seules, 8 fichiers de profil). **Dépend de** : 24, 27. **Parallèle avec** : 29 à 37.

### Branchements (derrière `rythmeVideo.<gen>`, éteint ; éteint = sortie identique, testé)

Chaque fiche de branchement crée `src/moteurs/montage-<gen>/rythme.ts` (adaptateur pur + appel du service de la fiche 07)
et ajoute **au plus 10 lignes** commentées « EFFETS-V4 » dans le point d'appel. Test commun obligatoire : « interrupteur
éteint → même sortie qu'avant (égalité profonde) » et « allumé → coupes et poses conformes à B.1/B.3, en 9:16 et 16:9 ».

#### 29 · `brancher-facecam-v1`

- **Autorisés** : `src/moteurs/montage-facecam/rythme.ts` (neuf), `src/moteurs/montage-facecam/chaine.ts` (ligne 682 : `rythme: "equilibre"` devient la valeur de l'adaptateur, défaut `"equilibre"`), `tests/moteurs/facecam-rythme.test.ts` (neuf).
- **Réussite** : éteint → `"equilibre"` et rien d'autre ; allumé → rythme de realisation via `versRythmeRealisation`, `zoomsImpact` ajoutés aux zooms du monteur (ceux du monteur gagnent en cas de conflit), calques via `poserObjetsAuPlan` existant ; déclinaisons 16:9 (`preparerDeclinaisons`) reçoivent les mêmes instants.
- **Taille** : petite. **Dépend de** : 05, 07, 13, 27. **Parallèle avec** : 31-37.

#### 30 · `brancher-facecam-enveloppes-v1` — Effets qui enveloppent la vidéo (éventail, téléphone, cadre, plein cadre)

- **Autorisés** : `src/moteurs/montage-facecam/enveloppes-rythme.ts` (neuf), `src/moteurs/montage-facecam/effets-chaine.ts`, `tests/moteurs/facecam-enveloppes-rythme.test.ts` (neuf).
- **Existe** : `effets-chaine.ts` (raccord des effets spéciaux, modèle exact), `plagesEnveloppe` (fiche 09).
- **Réussite** : les poses `enveloppe-video`/`plein-cadre` deviennent des demandes de rendu par plages comme les effets spéciaux ; jamais deux effets spéciaux sur la même plage ; éteint → aucune demande. **Si le passage d'une demande exige `src/services/monteur-facecam.ts` : EXCEPTION À DEMANDER** (plus petit changement : transmettre un champ facultatif `enveloppes` déjà calculé, sans logique).
- **Taille** : petite. **Dépend de** : 09, 12, 14, 15, 18, 22, 26, 29. **Parallèle avec** : 38, 39.

#### 31 · `brancher-demo-facecam-v1`

- **Autorisés** : `src/moteurs/montage-demo-facecam/rythme.ts` (neuf), `src/moteurs/montage-demo-facecam/chaine.ts`, `tests/moteurs/demo-facecam-rythme.test.ts` (neuf).
- **Réussite** : calques T/L et capture sur flou, jamais sur la bulle visage ni sur l'écran filmé ; pas de V ; snapshot existant inchangé quand éteint (`src/moteurs/montage-demo-facecam/__snapshots__`).
- **Taille** : petite. **Dépend de** : 05, 07, 27. **Parallèle avec** : 29, 32-37.

#### 32 · `brancher-facecam-animee-v1`

- **Autorisés** : `src/moteurs/montage-facecam-animee/rythme.ts` (neuf), `src/moteurs/montage-facecam-animee/chaine-v4.ts`, `tests/moteurs/facecam-animee-rythme.test.ts` (neuf).
- **Interdits** : `VideoAnimeeV4.tsx`, `briques-v4.tsx`, `master-v4.ts`, `videos-v4*.ts`.
- **Réussite** : seulement des calques T hors plaquettes (`retirerPiecesSousV4`, marge 200 ms) et des zooms via `zoom-gratuit-v4.ts` existant ; niveau toujours `dynamique` ; rien à l'intérieur d'une plaquette v4 (sinon : EXCEPTION À DEMANDER).
- **Taille** : petite. **Dépend de** : 05, 07, 27. **Parallèle avec** : 29, 31, 33-37.

#### 33 · `brancher-avocat-v1`

- **Autorisés** : `src/moteurs/montage-avocat/rythme.ts` (neuf), `src/moteurs/montage-avocat/index.ts` (fonction `orchestrer`, l. 759), `tests/moteurs/avocat-rythme.test.ts` (neuf).
- **Réussite** : le niveau d'intensité passé à `orchestrerMontage` vient de `versNiveauIntensite` quand allumé ; effets T limités à surlignage, étapes, listes ; aucun mème ni nuage ; éteint → `c.intensite.niveau` inchangé.
- **Taille** : petite. **Dépend de** : 05, 07, 27. **Parallèle avec** : 29, 31, 32, 34-37.

#### 34 · `brancher-cas-concret-v1`

- **Autorisés** : `src/moteurs/montage-cas-concret/rythme.ts` (neuf), `src/moteurs/montage-cas-concret/plan-scenes.ts`, `tests/moteurs/cas-concret-rythme.test.ts` (neuf).
- **Réussite** : poses T/P/L ajoutées dans les trous du plan (jamais sur une scène existante) ; durée des scènes inchangée ; éteint → plan identique (empreintes égales).
- **Taille** : petite. **Dépend de** : 05, 07, 25, 27. **Parallèle avec** : 29, 31-33, 35-37.

#### 35 · `brancher-tableau-anime-v1`

- **Autorisés** : `src/moteurs/montage-tableau/rythme.ts` (neuf), `src/moteurs/montage-tableau/fabriquer.ts`, `tests/moteurs/tableau-rythme.test.ts` (neuf).
- **Réussite** : seulement listes et étapes, jamais sur le dessin en cours ; aucune coupe ajoutée (le tableau est un plan continu : le rythme = événements de dessin) ; éteint → identique.
- **Taille** : petite. **Dépend de** : 05, 07, 25, 27. **Parallèle avec** : 29, 31-34, 36, 37.

#### 36 · `brancher-image-video-v1`

- **Autorisés** : `src/moteurs/montage-image-video/rythme.ts` (neuf), `src/moteurs/montage-image-video/mise-en-scene.ts`, `tests/moteurs/image-video-rythme.test.ts` (neuf).
- **Interdit** : `src/moteurs/montage-image-video/fabrication.ts`.
- **Réussite** : les changements d'image suivent la courbe d'accroche (densité B.2) sans changer le nombre d'images payées ; poses T/P/L ; éteint → identique.
- **Taille** : petite. **Dépend de** : 03, 05, 07, 27. **Parallèle avec** : 29, 31-35, 37.

#### 37 · `brancher-tutoriel-outil-v1`

- **Autorisés** : `src/moteurs/montage-tutoriel-outil/rythme.ts` (neuf), `src/moteurs/montage-tutoriel-outil/equipe/orchestre.ts` (autour de l. 398), `tests/moteurs/tutoriel-outil-rythme.test.ts` (neuf).
- **Réussite** : étapes, surlignage, capture sur flou, logos d'outils (`logos-outils/`) ; rien sur la zone de l'écran filmé ; mode sans voix → aucun effet calé sur des mots ; éteint → identique.
- **Taille** : petite. **Dépend de** : 05, 07, 27. **Parallèle avec** : 29, 31-36.

### Contrôles de bout en bout

#### 38 · `controle-deux-formats-v1` — Tous les effets, en 9:16 et en 16:9

- **Autorisés** : `tests/briques/rythme-video/effets-deux-formats.test.ts` (neuf).
- **Réussite** : pour chaque effet `CATALOGUE_EFFETS_RYTHME` dont la `source` existe : géométrie calculée en 1080×1920 et 1920×1080 → dans la zone sûre, hors visage (sauf portée `camera`/`enveloppe-video`), hors bande des sous-titres, texte ≥ 3 % de la hauteur ; durées de 0,4 s et de la plus longue permise ; aucun effet ne déclare un seul format.
- **Taille** : petite (1 fichier). **Dépend de** : 02, 04, tous les effets. **Parallèle avec** : 30, 39.

#### 39 · `controle-banc-reference-v1` — Le chef d'orchestre reproduit la référence

- **Autorisés** : `tests/briques/rythme-video/banc-reference.test.ts` (neuf), `tests/briques/rythme-video/donnees/mots-reference.ts` (neuf : 222,6 s de mots synthétiques réguliers, ~2,6 mots/s, phrases de 6 à 14 mots).
- **Réussite** : en dynamique, `mesurerRythmeNiveau` sur la sortie du planificateur + courbe → 24 à 36 coupes/min, plan médian 1,6 à 2,4 s, tranche 1 ≥ 1,3 × moyenne, aucune coupe au milieu d'un mot ; standard ≈ 18/min ; sobre ≈ 10/min ; mêmes coupes en 9:16 et 16:9 ; durées 5 s, 30 s, 60 s, 180 s sans exception ; 9 générateurs : effets posés ⊂ matrice B.3 ; `neutre` → aucun effet.
- **Taille** : petite. **Dépend de** : 03, 05, 06, 27. **Parallèle avec** : 30, 38.

---

## D. Consignes courtes prêtes à donner aux robots

> Chaque consigne se lit seule. Le robot n'exécute rien : il rend un patch. Le relecteur lance la vérification indiquée.

**01 · rythme-contrat-effets-v1**

```
Studio Axion IA. Crée src/briques/rythme-video/effets/contrat.ts et src/briques/rythme-video/correspondances.ts, plus tests/briques/rythme-video/contrat-effets.test.ts. Ne touche à rien d'autre.
Lis d'abord (sans modifier) : src/briques/rythme-video/ (fiche RYTHME-REFERENCE-v1 : ses niveaux sobre|standard|dynamique), src/briques/dosage-motion/types.ts, src/briques/realisation/index.ts (type Rythme), src/briques/intensite/types.ts (NiveauIntensite).
contrat.ts : types DescripteurEffet { id; famille: "T"|"C"|"P"|"V"|"L"|"F"; portee: "coupe"|"camera"|"calque"|"plein-cadre"|"enveloppe-video"; dureeMs:{min;max}; ratios: ("9:16"|"4:5"|"1:1"|"16:9")[]; exigeVisage; exigeVideoFacecam; exigeMotFort; motsMax; etat:"pret"|"a-venir"; source: string }, PoseEffet { effetId; debutMs; finMs; motIndex; zone }, InstantRythme { tMs; motIndex; force:"coupe"|"accent" }.
correspondances.ts : niveauDepuisDosage(cran, generateur) (aucun→"aucun", sobre→"sobre", equilibre→"standard", dynamique→"dynamique"; inconnu ou absent → niveau par défaut passé en option, sinon "standard"), versRythmeRealisation (standard→"equilibre"), versNiveauIntensite (dynamique→"tres-dynamique", standard→"equilibre"). Fonctions totales, jamais d'exception.
Règles : pur, aucun réseau, aucune horloge, aucun hasard. Réutilise les types existants par import, ne recopie pas leurs valeurs.
Tests : table complète 4 crans × 3 échelles, valeur inconnue, undefined.
Vérifie : pnpm exec vitest run tests/briques/rythme-video/contrat-effets.test.ts puis pnpm exec tsc --noEmit
```

**02 · rythme-catalogue-effets-v1**

```
Crée src/briques/rythme-video/effets/catalogue.ts et tests/briques/rythme-video/catalogue-effets.test.ts. Rien d'autre.
Utilise le type DescripteurEffet de src/briques/rythme-video/effets/contrat.ts.
Exporte CATALOGUE_EFFETS_RYTHME (readonly, Object.freeze) avec ces ids : coupe-franche, pastille-montante, pile-pastilles, mot-emphase, surlignage-groupe, plein-ecran-icone, zoom-impact, mouvement-continu, eventail-cartes, telephone-3d, cadre-vertical, revelation-logo, carte-logo-tournante, carrousel-logos, rangee-logos, capture-fond-flou, nuage-papiers, liste-construite, liste-cascade, noir-blanc-tampon, defile-etiquettes, etape-fond-flou, fin-logo-noir.
etat "pret" seulement pour coupe-franche et etape-fond-flou (source : src/briques/motion/titres-couverture/etapes.ts). Tous les autres "a-venir".
source = chemin du fichier pur de l'effet, pris dans plans/PLAN-EFFETS-V4.md section B.4 et C (ex. zoom-impact → src/briques/realisation/zooms-impact.ts).
Chaque effet déclare au moins "9:16" et "16:9". Famille et portée selon la section B.3 du plan.
Exporte aussi effetParId(id) (undefined si inconnu).
Tests : ids uniques ; 23 entrées ; chaque effet a 9:16 et 16:9 ; dureeMs.min ≤ max ; seuls 2 "pret".
Vérifie : pnpm exec vitest run tests/briques/rythme-video/catalogue-effets.test.ts puis pnpm exec tsc --noEmit
```

**03 · rythme-courbe-accroche-v1**

```
Crée src/briques/rythme-video/courbe-accroche.ts et tests/briques/rythme-video/courbe-accroche.test.ts. Rien d'autre.
But : densité de coupes « accroche dense puis régulier », proportionnelle à la durée, sans durée figée.
Cibles par niveau (coupes/min) : dynamique 30, standard 18, sobre 10, aucun 0.
Vidéo courte (≤ 60 s) : premiers 25 % de la durée (bornés 3 s..15 s) ×1,5 ; corps ×1,0 ; derniers 15 % ×0,9 (pas de baisse si durée < 20 s).
Vidéo longue (> 60 s) : premières 30 s ×1,35 ; jusqu'aux 2/3 ×1,0 ; dernier tiers ×0,8.
Lisse les paliers sur 2 s (pas de saut brutal).
Exporte densiteA(tMs, dureeMs, niveau) et cibleCoupesParTranche(dureeMs, niveau, trancheMs = 30000) → nombre[] par tranche.
Pur, total (durée ≤ 0 ou NaN → []), aucun hasard.
Tests : durées 5, 15, 30, 60, 90, 180, 222,6 s ; total dynamique sur 222,6 s = 114 ±15 % ; tranche 1 ≥ 1,3 × moyenne ; dernier tiers ≤ 0,85 × moyenne (longue) ; < 20 s sans baisse finale.
Vérifie : pnpm exec vitest run tests/briques/rythme-video/courbe-accroche.test.ts puis pnpm exec tsc --noEmit
```

**04 · rythme-placement-formats-v1**

```
Crée src/briques/rythme-video/placement.ts et tests/briques/rythme-video/placement.test.ts. Rien d'autre.
Lis sans modifier : src/briques/formats-facecam/zones.ts (zoneSure, rectangleSur, seRecouvrent), src/briques/plan-scenes/zones.ts (ZONE_VISAGE, en %), src/briques/plan-scenes-generateurs/dessin-facecam.ts (bandeSousTitres).
Exporte placer(portee, ratio, options?: { visage?: Rectangle; sousTitresCentrePct?: number }) → Rectangle en % du cadre, ou null si aucune place.
Règles : 9:16, 4:5, 1:1 → calques en moitié haute hors visage ; 16:9 → bande gauche ou droite du visage (la plus large) ; "plein-cadre" et "enveloppe-video" → zone sûre entière ; "camera" et "coupe" → null (pas de rectangle).
Jamais de recouvrement avec le visage ni la bande des sous-titres ; toujours dans la zone sûre du ratio. Ne lève jamais.
Tests : 4 ratios × 5 portées ; visage décalé à gauche/droite en 16:9 ; sous-titres hauts.
Vérifie : pnpm exec vitest run tests/briques/rythme-video/placement.test.ts puis pnpm exec tsc --noEmit
```

**05 · rythme-distributeur-v1**

```
Crée src/briques/rythme-video/distributeur.ts et tests/briques/rythme-video/distributeur.test.ts. Rien d'autre (ne modifie pas les fichiers de RYTHME-REFERENCE-v1).
Lis : src/briques/rythme-video/effets/contrat.ts, effets/catalogue.ts, courbe-accroche.ts, le planificateur de RYTHME-REFERENCE-v1, src/briques/sous-titres/mots-importants.ts (estMotFort), src/briques/intensite/orchestrateur.ts (modèle).
Exporte depuisPlanificateur(sortieReference) → InstantRythme[] et distribuerEffets({ instants, mots, dureeMs, niveau, ratio, permis: string[], catalogue, graine }) → PoseEffet[] triées par debutMs.
Densités (effets hors coupe) : dynamique 1 / 6-8 s, standard 1 / 10-12 s, sobre 1 / 20 s ; plein-cadre ≤ 1/20 s, 1/30 s, 1/60 s ; vidéo ≤ 15 s : 1 effet lourd (plein-cadre ou enveloppe-video) au plus ; ≤ 60 s : 2.
Un effet exigeMotFort seulement sur un mot fort ; même effet jamais deux fois à moins de 20 s ; pas deux "calque" ni deux "plein-cadre" en même temps ; debutMs = début d'un mot.
Effets "a-venir" ou hors permis : jamais posés. permis vide → [].
Hasard : uniquement par la graine (src/briques/motion/petits-objets/graine.ts).
Tests : déterminisme ; chaque règle ; 9:16 et 16:9 ; durées 5 s et 180 s.
Vérifie : pnpm exec vitest run tests/briques/rythme-video/distributeur.test.ts puis pnpm exec tsc --noEmit
```

**06 · rythme-mesure-niveaux-v1**

```
Crée src/briques/composition/rythme-mesure-niveaux.ts et tests/briques/composition/rythme-mesure-niveaux.test.ts. NE MODIFIE PAS src/briques/composition/rythme-mesure.ts.
Exporte mesurerRythmeNiveau(coupesMs: number[], dureeMs: number, niveau) → { coupesParMinute, planMedianS, planMinS, planMaxS, parTranche30s: number[], reserves: string[] }.
Tolérances : dynamique 24-36 coupes/min et médian 1,6-2,4 s ; standard 14-22 et 2,5-3,5 s ; sobre 8-12 et 4-6 s.
Hors tolérance → réserve « À vérifier : … » (jamais une erreur, jamais bloquant). Nombres écrits avec virgule (comme rythme-mesure.ts).
Entrée vide ou durée nulle → mesure à 0 + réserve, pas d'exception.
Tests : série de référence (114 coupes sur 222,6 s, tranches 21,16,15,17,15,12,13,5) → 30,7/min, aucune réserve en dynamique, réserve en sobre.
Vérifie : pnpm exec vitest run tests/briques/composition/rythme-mesure-niveaux.test.ts puis pnpm exec tsc --noEmit
```

**07 · rythme-interrupteurs-v1**

```
Crée src/briques/rythme-video/reglage.ts, src/services/rythme-video.ts, tests/briques/rythme-video/reglage.test.ts. Modifie seulement tests/usine/inventaire/habillage-et-briques.test.ts (ajout d'UN gabarit). Ne touche pas src/services/reglages.ts.
reglage.ts (pur) : cleReglageRythme(gen) = `rythmeVideo.${gen}` ; reglageRythme(lire, gen) → Promise<{ niveau?: string } | null> : null sauf valeur true exacte ou { actif: true, niveau? } ; lecture en échec → null.
Service : export async function lireReglageRythme(gen) qui appelle lireParametre<unknown>(cleReglageRythme(gen), false) (même forme que les autres services qui lisent un réglage).
Inventaire : ajoute dans gabarits un objet { gabarit: "rythmeVideo.*", etat: "eteint", appel: "src/services/rythme-video.ts", motif: <regex exacte de l'appel> } — lis tests/usine/interrupteurs-inventaire.test.ts (type Gabarit) avant.
Tests : true, false, null, "true" (chaîne → éteint), { actif: true }, { actif: true, niveau: "dynamique" }, lecture qui rejette.
Vérifie : pnpm exec vitest run tests/briques/rythme-video/reglage.test.ts tests/usine/inventaire/habillage-et-briques.test.ts puis pnpm exec tsc --noEmit
```

**08 · effets-flou-mouvement-v1**

```
Crée src/briques/motion/camera-couverture/flou-mouvement.ts, studio-rendu/compositions/commune/ecrans-couverture/FlouMouvement.tsx, tests/briques/motion/flou-mouvement.test.ts.
Flou de mouvement MAISON par échos (aucun paquet ajouté, @remotion/motion-blur absent et interdit).
flou-mouvement.ts (pur, imports RELATIFS seulement, aucun React) : export const FLOU_MOUVEMENT_ACTIF = false ; echosDeMouvement(position: (tS: number) => { x: number; y: number; rot: number }, tS, ips, options?: { echos?: number (≤5, défaut 4); flouMaxPx?: number (≤12) }) → { dx; dy; drot; opacite }[].
Vitesse = différence de position sur 1 image ; vitesse nulle → [{0,0,0,1}] ; opacités décroissantes, somme ≤ 1,6 ; décalages bornés.
FlouMouvement.tsx : enveloppe ses enfants et les répète selon les échos (position absolue, opacité) ; utilise useCurrentFrame/useVideoConfig ; imports relatifs vers src/briques.
Tests : vitesse nulle, rapide, bornes, déterminisme, toile 1080×1920 et 1920×1080 (mêmes proportions).
Vérifie : pnpm exec vitest run tests/briques/motion/flou-mouvement.test.ts puis pnpm exec tsc --noEmit puis pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit
```

**09 · effets-enveloppe-video-v1**

```
Crée src/briques/rythme-video/enveloppe-video.ts et tests/briques/rythme-video/enveloppe-video.test.ts. Rien d'autre.
Lis comme modèles (sans modifier) : src/briques/effets-speciaux/demande.ts, src/briques/rendu-par-plages/index.ts, src/briques/zoom-gratuit/regles.ts (DEBUT_INTERDIT_SEC, FIN_INTERDITE_SEC).
Exporte plagesEnveloppe(poses: PoseEffet[], catalogue, { ips: 25; dureeImages: number }) → { mode: "aucun"|"plages"|"entier"; plages: { debut; fin; effetId }[] }.
Garde seulement les poses de portée "enveloppe-video" ou "plein-cadre" ; convertit ms → images ; fusionne si écart < 3 images ; borne à la vidéo ; retire ce qui tombe dans les 0,8 premières s ou la dernière s ; part totale > 60 % → "entier".
Pur, total, aucune exception.
Tests : aucune pose, une, chevauchantes, collées, début/fin interdits, 60 %.
Vérifie : pnpm exec vitest run tests/briques/rythme-video/enveloppe-video.test.ts puis pnpm exec tsc --noEmit
```

**10 · effet-pastilles-mot-v1**

```
Crée src/briques/motion/texte-effets/pastille-montante.ts, studio-rendu/compositions/commune/texte-effets/PastilleMontante.tsx, studio-rendu/compositions/commune/texte-effets/PilePastilles.tsx, tests/briques/texte-effets/pastille-montante.test.ts.
N'édite pas src/briques/sous-titres/escalier.ts ni pastille.ts : importe-les (imports RELATIFS, jamais @/).
Pur : export const PASTILLES_MOT_ACTIF = false ; pastilleAuTemps(image, ips, { debutImage, dureeImages }) → { decalageYPct, echelle, opacite } : monte du bas en 0,3 s avec dépassement ≤ 6 %, sortie 6 images ; pileAuTemps(lignes: string[], debutsMotsImages: number[], image, ips, zone, taillePx) : réutilise geometrieEscalier ; chaque marche apparaît au début de SON mot.
1 à 4 mots par pastille (sinon null). Aucune durée de tenue figée : la fin vient de l'appelant.
Couleurs : PALETTE de src/briques/charte/axion-2026.ts seulement (aucun bleu).
Composants : délèguent tout au pur ; police Manrope déjà chargée par le rendu.
Tests : temps 0, milieu, fin ; 9:16 (1080×1920) et 16:9 (1920×1080) dans la zone utile ; 5 mots → null.
Vérifie : pnpm exec vitest run tests/briques/texte-effets/pastille-montante.test.ts puis pnpm exec tsc --noEmit puis pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit
```

**11 · effet-mot-emphase-v1**

```
Crée src/briques/motion/texte-effets/mot-emphase.ts, studio-rendu/compositions/commune/texte-effets/MotEmphase.tsx, tests/briques/texte-effets/mot-emphase.test.ts.
Réutilise sans les modifier : src/briques/motion/petits-objets/soulignements.tsx (OBJET_SURLIGNEUR), fleches.tsx, TraceSvg.tsx, tons.ts (couleurDuTon). Police italique : studio-rendu/compositions/commune/polices/InstrumentSerif-Italic.ttf.
Pur (imports relatifs) : export const MOT_EMPHASE_ACTIF = false ; emphaseAuTemps(image, ips, { debutMotImage, finMotImage }) → { mot: {opacite, echelle}, soulignement: avancement 0..1, fleche: avancement 0..1 } — mot 0→0,25 s, soulignement 0,25→0,5 s, flèche 0,4→0,7 s, tenue jusqu'à fin du mot + 0,4 s ; surlignageGroupe(boitesMots, image, ips, debutsMots) → bandes par ligne balayées dans l'ordre des mots.
Un seul mot ≤ 14 lettres (sinon null) ; largeur du mot ≤ 70 % de la largeur utile ; flèche orientée hors du visage (ZONE_VISAGE de src/briques/plan-scenes/zones.ts recopiée par import relatif).
Ton, jamais couleur en dur.
Tests : phases, 15 lettres → null, 9:16 et 16:9, flèche jamais vers le visage.
Vérifie : pnpm exec vitest run tests/briques/texte-effets/mot-emphase.test.ts puis pnpm exec tsc --noEmit puis pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit
```

**12 · effet-plein-ecran-icone-v1**

```
Crée src/briques/motion/ecrans-couverture/plein-ecran-icone.ts, studio-rendu/compositions/commune/ecrans-couverture/PleinEcranIcone.tsx, tests/briques/motion/plein-ecran-icone.test.ts.
Réutilise : src/briques/motion/bibliotheque-icones/IconeAnimee.tsx, src/briques/motion/petits-objets/icones-objets.ts, PALETTE de src/briques/charte/axion-2026.ts, src/briques/motion/camera-couverture/flou-mouvement.ts (sortie).
Pur : export const PLEIN_ECRAN_ICONE_ACTIF = false ; export const FOND_PLEIN_ECRAN = "noir" (commentaire : « bleu = décision de Williams, la charte l'interdit ») ; geometriePleinEcran({ largeur, hauteur, mots: 1..3 }) → icône (≤ 30 % de la petite dimension) + pastilles (colonne en 9:16, ligne en 16:9), dans la zone sûre (marges 6 %) ; pleinEcranAuTemps(image, ips, debutsMotsImages) : entrée 8 à 10 images, chaque pastille au début de son mot, sortie 6 images.
Fond noir ou terracotta ; texte ivoire ; jamais terracotta sur noir.
Tests : 1, 2, 3 mots ; 4 mots → null ; 9:16 et 16:9 ; ordre d'apparition = ordre des mots.
Vérifie : pnpm exec vitest run tests/briques/motion/plein-ecran-icone.test.ts puis pnpm exec tsc --noEmit puis pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit
```

**13 · camera-impact-mouvements-v1**

```
Crée src/briques/realisation/zooms-impact.ts, src/briques/realisation/mouvements-continus.ts, tests/briques/realisation/camera-rythme.test.ts. NE MODIFIE PAS realisation/index.ts, grammaire.ts, zooms.ts.
Lis : src/briques/realisation/zooms.ts (ZoomDemande, ZOOM_TAILLE = 115, ZOOM_MIN_SEC), grammaire.ts (GRAMMAIRE_MONTAGE, verifierGrammaire), src/briques/motion/camera-couverture/courbes-camera.ts, src/briques/rythme-video/correspondances.ts.
zoomsImpact(motsForts: { debutSec; finSec }[], niveau, dureeSec) → ZoomDemande[] : taille 115 JAMAIS plus, durée ≥ ZOOM_MIN_SEC, jamais deux de suite sans plan large entre, densité : dynamique 1/8 s, standard 1/15 s, sobre 1/30 s.
mouvementsContinus(plans, niveau) → { debutSec; finSec; deTaille; aTaille }[] : ~1 s, +3 % au plus (zoomLentPctParSecMax), dynamique 1 / 4 s, standard 1 / 8 s, sobre aucun ; jamais sur un plan < 1,5 s.
verifierGrammaire ne doit rendre AUCUN écart sur tes sorties.
Tests : chaque niveau, bornes, 9/16 et 16/9 (appliquerZooms avec les deux ratios), vidéo de 5 s et de 180 s.
Vérifie : pnpm exec vitest run tests/briques/realisation/camera-rythme.test.ts puis pnpm exec tsc --noEmit
```

**14 · effet-eventail-cartes-v1**

```
Crée src/briques/motion/ecrans-couverture/eventail-cartes.ts, studio-rendu/compositions/commune/ecrans-couverture/EventailCartes.tsx, tests/briques/motion/eventail-cartes.test.ts.
Réutilise (imports relatifs) : carte-video.ts (geometrieCarteVideo, RAYON_CARTE, MARGE_CARTE), ../camera-couverture/flou-mouvement.ts.
Pur : export const EVENTAIL_CARTES_ACTIF = false ; geometrieEventail({ largeur, hauteur, cartes: 2..4, t, debut }) → cartes { x, y, w, h, rayon, angleDeg, opacite, echos } : cartes 9:16, angles symétriques ≤ 12°, chevauchement 20-35 %, ouverture 0,4 s, décalage 3 images entre cartes, échos de flou pendant l'ouverture seulement.
Surface couverte ≤ 70 % en 16:9, ≤ 85 % en 9:16 (la face caméra reste visible). Hors bornes (1 ou 5 cartes) → null.
Composant : OffthreadVideo muette par carte ; src absente → carte vide neutre, sans erreur (modèle : TelephoneRecadre.tsx, à lire seulement).
Tests : 2, 3, 4 cartes ; 9:16 et 16:9 dans la zone sûre ; symétrie ; t avant/pendant/après ouverture.
Vérifie : pnpm exec vitest run tests/briques/motion/eventail-cartes.test.ts puis pnpm exec tsc --noEmit puis pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit
```

**15 · effet-telephone-3d-v1**

```
Crée src/briques/motion/ecrans-couverture/telephone-3d.ts, studio-rendu/compositions/commune/ecrans-couverture/TelephoneTroisD.tsx, studio-rendu/compositions/commune/ecrans-couverture/CadreVerticalSombre.tsx, tests/briques/motion/telephone-3d.test.ts.
N'édite pas ecrans-composes.ts, TelephoneRecadre.tsx, fenetre-inclinee.ts : importe geometrieTelephoneRecadre, styleInclinaison, geometrieCarteVideo.
Pur : export const TELEPHONE_3D_ACTIF = false ; export const BASCULE_MAX_DEG = 35 ; telephoneAuTemps(t, { mode: "incline"|"bascule"|"suite"|"pile"; n: 1..3; debut }) → par téléphone { rotateX, rotateY, rotateZ, echelle, txPct, tyPct, opacite } ; inclinaison ≤ 20°, bascule ≤ 35°, retour à 0° à la fin ; "suite" : le suivant chasse le précédent ; "pile" : décalage 6 %.
CSS perspective seulement, aucun moteur 3D. Vidéo de la face caméra muette dans l'écran.
Cadre vertical sombre : carte 9:16 sur fond PALETTE.noir en 16:9 ; carte 4:5 sur fond noir en 9:16.
Tests : chaque mode, n hors bornes → null, angles bornés, dans la zone sûre en 9:16 et 16:9.
Vérifie : pnpm exec vitest run tests/briques/motion/telephone-3d.test.ts puis pnpm exec tsc --noEmit puis pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit
```

**16 · logo-revelation-v1**

```
Crée src/briques/motion/logos-marques/revelation.ts, studio-rendu/compositions/commune/logos/RevelationLogo.tsx, tests/briques/motion/logos-revelation.test.ts.
N'édite pas src/briques/motion/logos-marques/donnees.ts ni les fichiers de LOGOS-ANIMATIONS-v1 ; lis-les pour réutiliser le dessin d'un logo.
Pur (imports relatifs) : export const REVELATION_LOGO_ACTIF = false ; cubeAuTemps(t, debut) → { rotateY, faceVisible } (4 faces, quarts de tour, arrêt net sur la face logo en ≤ 0,8 s) ; lettresAuTemps(nom, image, ips, debutImage) → par lettre { opacite, decalageYPct } (une lettre toutes les 2 images).
logoPourRevelation(id, { apercu?: boolean }) : statut "a-valider" refusé sauf apercu ; id inconnu → { repli: "texte", nom }.
Taille du logo ≤ 40 % de la petite dimension en 9:16 et 16:9, centré.
Tests : cube à 0, milieu, fin ; lettres ; statut ; repli ; deux formats.
Vérifie : pnpm exec vitest run tests/briques/motion/logos-revelation.test.ts puis pnpm exec tsc --noEmit puis pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit
```

**17 · logo-cartes-carrousel-v1**

```
Crée src/briques/motion/logos-marques/cartes-logo.ts, studio-rendu/compositions/commune/logos/CartesLogo.tsx, tests/briques/motion/logos-cartes.test.ts.
Réutilise (imports relatifs) : ../ecrans-couverture/eventail-cartes.ts (geometrieEventail), ../camera-couverture/flou-mouvement.ts, logos-marques/donnees.ts (LOGOS_MARQUES) ; même règle de statut que revelation.ts (a-valider refusé sauf apercu).
Pur : export const CARTES_LOGO_ACTIF = false ; carteLogoTournante(t, debut) → { rotateY: 0→360 en 0,5 s, echos, puis eventail: geometrieEventail(...) } ; carrouselLogos({ n: 2..6, t, debut, largeur, hauteur }) → cartes entrant par la droite, une toutes les 4 images, échos horizontaux pendant l'entrée, arrêt aligné ; 16:9 : une rangée ; 9:16 : 2 rangées si n > 3.
Une carte = logo + nom. Tout dans la zone sûre.
Tests : n hors bornes → null ; ordre d'entrée ; rangées selon le ratio ; deux formats.
Vérifie : pnpm exec vitest run tests/briques/motion/logos-cartes.test.ts puis pnpm exec tsc --noEmit puis pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit
```

**18 · effet-capture-fond-flou-v1**

```
Crée src/briques/motion/ecrans-couverture/capture-sur-flou.ts, studio-rendu/compositions/commune/ecrans-couverture/CaptureSurFlou.tsx, tests/briques/motion/capture-sur-flou.test.ts.
Réutilise sans modifier : src/briques/motion/habillage-commun/fond-flou-carte.ts (valeurs de flou et d'assombrissement), studio-rendu/compositions/avis-client/CarteAvisClient.tsx (pour une fiche d'avis : délégation pure).
Pur : export const CAPTURE_FOND_FLOU_ACTIF = false ; captureSurFlou({ largeur, hauteur, ratioCapture, t, debut }) → { carte: rect (≤ 80 % de la largeur en 16:9, ≤ 90 % en 9:16), ombre: rect décalé (2e forme, aucun filtre d'ombre), echelle 0,92→1 en 8 images, fond: { flouPx ≤ 12, assombrissement } }.
La capture est fournie par l'appelant (src) ; absente → rien n'est dessiné. Aucune adresse ni texte inventé.
Tests : ratios de capture 16:9, 9:16, 1:1 dans les deux formats de vidéo ; capture absente ; entrée.
Vérifie : pnpm exec vitest run tests/briques/motion/capture-sur-flou.test.ts puis pnpm exec tsc --noEmit puis pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit
```

**19 · objet-nuage-papiers-v1**

```
Crée src/briques/motion/petits-objets/nuage-papiers.tsx et tests/briques/motion/nuage-papiers.test.ts. N'inscris l'objet nulle part.
Lis le contrat src/briques/motion/petits-objets/contrat.ts (DefinitionObjet, verifierDefinition, SURFACE_MAX, MOTS_MAX) et les modèles post-it.tsx, papier-decoupe.ts, graine.ts, TraceSvg.tsx. Imports RELATIFS seulement.
Exporte OBJET_NUAGE_PAPIERS: DefinitionObjet<{ textes: string[] }> : id "objet-nuage-papiers", famille "etiquette", capacite "objet.etiquette", donnees "mots-dits", dureeSec { min: 0.8, max: 4 }.
valider : 3 à 6 textes, ≤ 4 mots chacun, sinon null. Positions et angles (≤ 8°) tirés de la graine, recouvrement entre papiers ≤ 15 %, apparition l'un après l'autre (3 images). Bord déchiré par papier-decoupe.ts. Tons, jamais couleurs en dur.
Exporte aussi dispositionNuage(n, graine, toile) (pure) pour les tests, et EXEMPLES_NUAGE_PAPIERS.
Tests : verifierDefinition → "ok" ; valider (2, 3, 6, 7 textes ; 5 mots) ; recouvrement ; surface ≤ 0,6 ; toiles 9:16 et 16:9 ; déterminisme.
Vérifie : pnpm exec vitest run tests/briques/motion/nuage-papiers.test.ts puis pnpm exec tsc --noEmit
```

**20 · objet-liste-cascade-v1**

```
Crée src/briques/motion/petits-objets/liste-cascade.tsx et tests/briques/motion/liste-cascade.test.ts. N'inscris l'objet nulle part.
Lis contrat.ts, cartes.tsx, ../disposition-liste.ts, schema-flux.tsx (phaseObjet), progres.ts. Imports RELATIFS seulement.
Exporte OBJET_LISTE_CASCADE: DefinitionObjet<{ lignes: string[]; mode: "construite"|"cascade"; choisie?: number; instantsMs?: number[] }> : id "objet-liste-cascade", famille "etiquette", capacite "objet.cartes", donnees "mots-dits", dureeSec { min: 1, max: 4 }.
2 à 5 lignes, ≤ 4 mots chacune. Chaque ligne entre à son instant (instantsMs = début du mot qui la dit ; absent → répartition égale). "construite" : la ligne choisie se marque (coche) à la fin ; "cascade" : descente décalée de 3 images.
Disposition : colonne ; en toile 16:9 et ≥ 4 lignes : 2 colonnes. Pure fonction dispositionListe(n, toile) exportée pour les tests.
Tests : verifierDefinition "ok" ; bornes ; ordre d'entrée ; 9:16 et 16:9 ; surface ≤ 0,6.
Vérifie : pnpm exec vitest run tests/briques/motion/liste-cascade.test.ts puis pnpm exec tsc --noEmit
```

**21 · effet-noir-blanc-tampon-v1**

```
Crée src/briques/motion/petits-objets/tampon-echec.tsx, src/briques/composition/noir-blanc-tampon.ts, tests/briques/composition/noir-blanc-tampon.test.ts.
N'édite pas habillage-commun/noir-blanc.ts ni composition/plages-noir-blanc.ts : importe-les.
tampon-echec.tsx (imports relatifs, contrat.ts) : OBJET_TAMPON_ECHEC id "objet-tampon-echec", famille "marque", capacite "objet.marque", donnees "aucune" ; texte dans la LISTE FERMÉE TEXTES_TAMPON_ECHEC = ["Raté", "Perdu", "Échec"] ; tampon incliné ≤ 10°, frappe échelle 1,4→1 en 3 images ; tons de la charte.
INTERDIT : reprendre le visuel « Wasted » d'un jeu vidéo (mot, police, bandeau, couleurs) : écris-le en commentaire.
noir-blanc-tampon.ts : export const NOIR_BLANC_TAMPON_ACTIF = false ; tamponsDesPlages(plages: PlageNoirBlanc[]) → { debutSec: début + 0,2 s; finSec: fin de plage; texte: TEXTES_TAMPON_ECHEC[0] }[] ; aucune plage → [].
Placement : centré, hors ZONE_VISAGE, en 9:16 et 16:9.
Tests : 0, 1, 2 plages ; texte hors liste refusé (valider → null) ; deux formats.
Vérifie : pnpm exec vitest run tests/briques/composition/noir-blanc-tampon.test.ts puis pnpm exec tsc --noEmit
```

**22 · effet-defile-etiquettes-v1**

```
Crée src/briques/motion/ecrans-couverture/defile-etiquettes.ts, studio-rendu/compositions/commune/ecrans-couverture/DefileEtiquettes.tsx, tests/briques/motion/defile-etiquettes.test.ts.
Réutilise sans modifier : ecrans-composes.ts (geometrieFil), textes-generiques.ts (garde : aucune marque, pseudo, mot-dièse), ../petits-objets/graine.ts.
Pur : export const DEFILE_ETIQUETTES_ACTIF = false ; defileEtiquettes({ largeur, hauteur, cartes: 2..6, etiquettes: string[], t, graine }) → cartes 9:16 qui défilent à vitesse constante + une étiquette par carte (≤ 3 mots, angle −8°..+8° selon la graine) qui tombe 4 images après l'entrée de sa carte.
Étiquette refusée par la garde → carte sans étiquette. 16:9 : rangée horizontale ; 9:16 : colonne. Vidéos absentes → cartes neutres.
Tests : vitesse constante (dérivée égale), angles bornés, garde des textes, deux formats, déterminisme.
Vérifie : pnpm exec vitest run tests/briques/motion/defile-etiquettes.test.ts puis pnpm exec tsc --noEmit puis pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit
```

**23 · fin-logo-noir-v1**

```
Crée studio-rendu/compositions/commune/fin/logo-construit.ts, studio-rendu/compositions/commune/fin/FinLogoNoir.tsx, tests/briques/fins/fin-logo-noir.test.ts.
N'édite pas fin/plan.ts, fin/Fin.tsx, fin/CarteFinAxion.tsx, MentionIA.tsx. Logo : studio-rendu/compositions/commune/fin/logo-axion-fond-sombre.png (Img + staticFile ou import, comme CarteFinAxion.tsx).
logo-construit.ts (pur, sans React) : export const FIN_LOGO_NOIR_ACTIF = false ; finLogoAuTemps(tMs, dureeMs) → { revelation: 0..1 (masque, 0→40 %), opaciteLogo, opaciteNoir: 0 jusqu'à 75 % puis →1 } ; dureeMs bornée 1500..4000 ; geometrieLogo(largeur, hauteur) → carré centré ≤ 35 % de la petite dimension.
Dernière image = noir complet. Rien dans la bande basse des sous-titres (y 63-70 %).
Tests : phases, bornes de durée, dernière image noire, 9:16 et 16:9.
Vérifie : pnpm exec vitest run tests/briques/fins/fin-logo-noir.test.ts puis pnpm exec tsc --noEmit puis pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit
```

**24 · inscription-capacites-v4-v1**

```
Modifie src/briques/bibliotheque-video/noms.ts (ajout des ids), src/briques/bibliotheque-video/catalogue/index.ts (une ligne d'import + un spread) ; crée src/briques/bibliotheque-video/catalogue/effets-v4.ts et tests/bibliotheque-video/catalogue-effets-v4.test.ts.
Lis catalogue/types.ts (LigneCatalogue), catalogue/tendances-2027.ts (modèle), noms.ts (forme de ID et FAMILLES_CAPACITE), src/briques/rythme-video/effets/catalogue.ts.
Une capacité "effet.<id>" par effet du catalogue rythme sauf coupe-franche et etape-fond-flou ; toutes etat "prevu", chantier "EFFETS-V4", decision "Allumage Williams".
Aucun profil modifié. Ids uniques dans CATALOGUE_CAPACITES.
Tests : présence de chaque id, état prevu, unicité ; relance aussi les tests existants du dossier tests/bibliotheque-video.
Vérifie : pnpm exec vitest run tests/bibliotheque-video puis pnpm exec tsc --noEmit
```

**25 · inscription-objets-plan-v1**

```
Modifie src/briques/plan-scenes/briques/objets-inscrits.ts ; crée tests/briques/plan-scenes-objets/objets-v4-inscrits.test.ts.
Ajoute à OBJETS_PLAN_SCENES : OBJET_NUAGE_PAPIERS (petits-objets/nuage-papiers.tsx), OBJET_LISTE_CASCADE (liste-cascade.tsx), OBJET_TAMPON_ECHEC (tampon-echec.tsx), avec un commentaire « EFFETS-V4 : porte fermée ». Imports RELATIFS seulement ; n'importe jamais plan-scenes-objets/registre.ts.
Porte fermée : avec objetsPermis vide (défaut), la consigne envoyée à Claude et un plan d'exemple restent identiques (compare les empreintes avant/après dans le test).
Tests : les 3 objets sont inscrits ; verifierDefinition "ok" ; porte fermée identique.
Vérifie : pnpm exec vitest run tests/briques/plan-scenes-objets tests/briques/plan-scenes puis pnpm exec tsc --noEmit
```

**26 · inscription-compositions-v1**

```
Crée studio-rendu/compositions/commune/effets-v4/Compositions.tsx et studio-rendu/compositions/commune/effets-v4/exemples.ts ; modifie studio-rendu/compositions/Racine.tsx (une ligne d'import, une balise <CompositionsEffetsV4 />, comme CompositionsEffets).
Pour chaque composant : FlouMouvement, PastilleMontante, PilePastilles, MotEmphase, PleinEcranIcone, EventailCartes, TelephoneTroisD, CadreVerticalSombre, RevelationLogo, CartesLogo, CaptureSurFlou, DefileEtiquettes, FinLogoNoir : DEUX <Composition> : id "<Nom>-9x16" (1080×1920) et "<Nom>-16x9" (1920×1080), fps 25, durée 75 à 100 images, defaultProps pris dans exemples.ts.
Exemples : aucun texte de marque réelle sauf logos avec apercu: true ; vidéos absentes (cartes neutres).
Ids de composition uniques dans Racine.
Vérifie : pnpm exec tsc -p studio-rendu/tsconfig.json --noEmit puis pnpm exec tsc --noEmit
```

**27 · rythme-effets-par-generateur-v1**

```
Crée src/briques/rythme-video/effets/par-generateur.ts et tests/briques/rythme-video/par-generateur.test.ts. Ne modifie pas les fichiers de RYTHME-REFERENCE-v1.
Recopie la matrice B.3 de plans/PLAN-EFFETS-V4.md : EFFETS_PAR_GENERATEUR[gen][niveau] = ids d'effets (catalogue rythme), pour facecam, facecam-animee, demo-facecam, avocat, cas-concret, tableau-anime, image-video, tutoriel-outil, neutre.
Exporte niveauxPermis(gen), niveauParDefaut(gen), effetsPermis(gen, niveau) ; générateur inconnu ou neutre → [] et "aucun".
Cohérence à tester avec src/briques/dosage-motion/crans.ts (CRANS_PERMIS, DOSAGE_DEFAUT_CODE) via niveauDepuisDosage (correspondances.ts) ; note : dosage dit "tableau", le générateur s'appelle "tableau-anime" : mets la correspondance.
facecam-animee : aucun effet de famille V, P ou L. etape-fond-flou et rangee-logos présents là où B.3 les met.
Tests : chaque générateur × niveau ; tous les ids existent dans le catalogue ; neutre vide.
Vérifie : pnpm exec vitest run tests/briques/rythme-video/par-generateur.test.ts puis pnpm exec tsc --noEmit
```

**28 · profils-permissions-v4-v1**

```
Modifie seulement src/briques/bibliotheque-video/profils/{facecam,facecam-animee,demo-facecam,avocat,cas-concret,tableau-anime,image-video,tutoriel-outil}.ts ; crée tests/bibliotheque-video/profils-effets-v4.test.ts.
Pour chaque profil, ajoute les capacités "effet.*" (ID de noms.ts) que src/briques/rythme-video/effets/par-generateur.ts ouvre à ce générateur, TOUTES { permis: false, decision: "Allumage Williams (PLAN-EFFETS-V4)" }, sous un commentaire « EFFETS-V4 : prévu, jamais allumé ».
Ne change aucune autre ligne ; ne touche pas neutre.ts.
Tests : aucune capacité effet.* n'est permise ; chaque profil liste exactement les capacités de la matrice ; tests existants des profils verts.
Vérifie : pnpm exec vitest run tests/bibliotheque-video puis pnpm exec tsc --noEmit
```

**29 · brancher-facecam-v1**

```
Crée src/moteurs/montage-facecam/rythme.ts et tests/moteurs/facecam-rythme.test.ts ; modifie src/moteurs/montage-facecam/chaine.ts (≤ 10 lignes, commentées « EFFETS-V4 »). Ne touche pas src/services/monteur-facecam.ts.
Point d'appel : chaine.ts ligne ~682, `realiser({ …, rythme: "equilibre" })`.
rythme.ts : async rythmeFacecam(c, mots, dureeSec, ratio, deps = { lire: lireReglageRythme }) → { rythmeRealisation, zoomsImpact, poses } ; réglage éteint (null) → { rythmeRealisation: "equilibre", zoomsImpact: [], poses: [] }.
Allumé : niveau = niveauDepuisDosage(c.dosageMotion?.cran, "facecam") ; versRythmeRealisation ; zoomsImpact (src/briques/realisation/zooms-impact.ts) ajoutés APRÈS les zooms du monteur (le monteur gagne en cas de chevauchement) ; poses de distribuerEffets avec effetsPermis("facecam", niveau) ∩ profil.
Dans chaine.ts : remplace la valeur en dur par celle de rythmeFacecam ; les déclinaisons (preparerDeclinaisons) gardent les mêmes instants.
Tests : éteint → appel identique à aujourd'hui ("equilibre", zooms inchangés) ; allumé dynamique → rythme "dynamique" et zooms ≤ 115 ; ratio 9/16 et 16/9.
Vérifie : pnpm exec vitest run tests/moteurs/facecam-rythme.test.ts puis pnpm exec tsc --noEmit
```

**30 · brancher-facecam-enveloppes-v1**

```
Crée src/moteurs/montage-facecam/enveloppes-rythme.ts et tests/moteurs/facecam-enveloppes-rythme.test.ts ; modifie src/moteurs/montage-facecam/effets-chaine.ts (≤ 15 lignes « EFFETS-V4 »).
Lis effets-chaine.ts (raccord des effets spéciaux vitre/pli/zoom : c'est le modèle exact) et src/briques/rythme-video/enveloppe-video.ts.
enveloppes-rythme.ts : convertit les poses enveloppe-video/plein-cadre (sortie de rythmeFacecam) en demandes de rendu par plages, une composition par effet (ids de Racine : "<Nom>-9x16" / "<Nom>-16x9" selon le ratio), vidéo source muette passée en src.
Jamais deux effets (spéciaux ou V4) sur la même plage : l'effet spécial du monteur gagne.
Éteint → aucune demande, effets-chaine.ts rend exactement la même chose.
SI tu dois modifier src/services/monteur-facecam.ts : ARRÊTE-TOI et écris « EXCEPTION À DEMANDER » dans le patch, avec le plus petit changement (passer un champ facultatif déjà calculé).
Tests : éteint identique ; une pose → une demande ; conflit avec un effet spécial ; 9:16 et 16:9.
Vérifie : pnpm exec vitest run tests/moteurs/facecam-enveloppes-rythme.test.ts puis pnpm exec tsc --noEmit
```

**31 · brancher-demo-facecam-v1**

```
Crée src/moteurs/montage-demo-facecam/rythme.ts et tests/moteurs/demo-facecam-rythme.test.ts ; modifie src/moteurs/montage-demo-facecam/chaine.ts (≤ 10 lignes « EFFETS-V4 »).
Même schéma que le face caméra : lireReglageRythme("demo-facecam") éteint → rien ne change ; allumé → poses distribuerEffets avec effetsPermis("demo-facecam", niveau).
Placement : jamais sur la bulle visage ni sur l'écran filmé (lis mise-en-page.ts pour leurs rectangles et passe-les comme obstacles) ; aucun effet de famille V.
Le snapshot existant (src/moteurs/montage-demo-facecam/__snapshots__) doit rester identique quand c'est éteint : ne le régénère pas.
Tests : éteint identique ; allumé standard : poses hors bulle et hors écran, en 9:16 et 16:9.
Vérifie : pnpm exec vitest run tests/moteurs/demo-facecam-rythme.test.ts src/moteurs/montage-demo-facecam puis pnpm exec tsc --noEmit
```

**32 · brancher-facecam-animee-v1**

```
Crée src/moteurs/montage-facecam-animee/rythme.ts et tests/moteurs/facecam-animee-rythme.test.ts ; modifie src/moteurs/montage-facecam-animee/chaine-v4.ts (≤ 10 lignes « EFFETS-V4 »).
INTERDIT : studio-rendu/compositions/interface-claire/VideoAnimeeV4.tsx, motion-v4/communs/briques-v4.tsx, master-v4.ts, videos-v4*.ts.
Niveau toujours "dynamique" (dosage : seul cran permis). Seuls effets : famille T en calques, retirés sous les plaquettes v4 par retirerPiecesSousV4 (src/briques/plan-scenes-generateurs/filtre-v4.ts, marge 200 ms) ; zooms seulement par zoom-gratuit-v4.ts existant.
Si un effet devait entrer DANS une plaquette v4 : ne le fais pas, écris « EXCEPTION À DEMANDER ».
Éteint → identique.
Tests : éteint identique ; allumé : aucune pose pendant une plaquette ; 9:16 et 16:9.
Vérifie : pnpm exec vitest run tests/moteurs/facecam-animee-rythme.test.ts puis pnpm exec tsc --noEmit
```

**33 · brancher-avocat-v1**

```
Crée src/moteurs/montage-avocat/rythme.ts et tests/moteurs/avocat-rythme.test.ts ; modifie src/moteurs/montage-avocat/index.ts, fonction orchestrer (~l. 759) seulement (≤ 8 lignes « EFFETS-V4 »).
Éteint : orchestrerMontage reçoit c.intensite.niveau comme aujourd'hui.
Allumé : niveau = niveauDepuisDosage(c.dosageMotion?.cran, "avocat") borné à sobre|standard ; niveau d'intensité = versNiveauIntensite(niveau) ; poses T limitées à surlignage-groupe, etape-fond-flou, liste-construite, liste-cascade ; jamais noir-blanc-tampon ni nuage-papiers.
Ne touche pas la ligne ~884 (chemin figé `fige: true`).
Tests : éteint identique ; allumé sobre/standard ; dynamique demandé → ramené à standard ; 9:16 et 16:9.
Vérifie : pnpm exec vitest run tests/moteurs/avocat-rythme.test.ts src/moteurs/montage-avocat puis pnpm exec tsc --noEmit
```

**34 · brancher-cas-concret-v1**

```
Crée src/moteurs/montage-cas-concret/rythme.ts et tests/moteurs/cas-concret-rythme.test.ts ; modifie src/moteurs/montage-cas-concret/plan-scenes.ts (≤ 10 lignes « EFFETS-V4 »).
Allumé : poses T/P/L (effetsPermis("cas-concret", niveau)) ajoutées dans les TROUS du plan de scènes, jamais sur une scène existante (modèle : src/briques/plan-scenes-generateurs/objets-au-plan.ts) ; durée et bornes des scènes existantes inchangées ; petits objets via les objets inscrits seulement.
Éteint → plan identique (mêmes empreintes de scènes).
Tests : éteint identique ; allumé : aucune scène existante déplacée ; 9:16 et 16:9.
Vérifie : pnpm exec vitest run tests/moteurs/cas-concret-rythme.test.ts puis pnpm exec tsc --noEmit
```

**35 · brancher-tableau-anime-v1**

```
Crée src/moteurs/montage-tableau/rythme.ts et tests/moteurs/tableau-rythme.test.ts ; modifie src/moteurs/montage-tableau/fabriquer.ts (≤ 10 lignes « EFFETS-V4 »).
Le générateur s'appelle "tableau-anime" dans rythme-video, "tableau" dans dosage-motion : utilise la correspondance de par-generateur.ts.
Allumé : seulement liste-construite, liste-cascade, etape-fond-flou, fin-logo-noir ; jamais pendant qu'un dessin se trace (lis densite.ts pour les intervalles de dessin) ; AUCUNE coupe ajoutée.
Éteint → identique.
Tests : éteint identique ; allumé : poses hors dessin, aucune coupe ; 9:16 et 16:9.
Vérifie : pnpm exec vitest run tests/moteurs/tableau-rythme.test.ts puis pnpm exec tsc --noEmit
```

**36 · brancher-image-video-v1**

```
Crée src/moteurs/montage-image-video/rythme.ts et tests/moteurs/image-video-rythme.test.ts ; modifie src/moteurs/montage-image-video/mise-en-scene.ts (≤ 10 lignes « EFFETS-V4 »). N'ouvre pas fabrication.ts.
Allumé : les instants de changement d'image suivent densiteA (courbe-accroche.ts) SANS changer le nombre d'images (aucun coût en plus : on déplace les changements, on n'en ajoute pas) ; poses T/P/L.
Éteint → identique.
Tests : éteint identique ; allumé : même nombre d'images, plus de changements dans l'accroche ; 9:16 et 16:9.
Vérifie : pnpm exec vitest run tests/moteurs/image-video-rythme.test.ts puis pnpm exec tsc --noEmit
```

**37 · brancher-tutoriel-outil-v1**

```
Crée src/moteurs/montage-tutoriel-outil/rythme.ts et tests/moteurs/tutoriel-outil-rythme.test.ts ; modifie src/moteurs/montage-tutoriel-outil/equipe/orchestre.ts (autour de la ligne 398, ≤ 10 lignes « EFFETS-V4 »).
Allumé : etape-fond-flou, surlignage-groupe, capture-fond-flou, liste-* et logos d'outils (src/briques/motion/logos-outils/, repli texte si absent) ; rien sur la zone de l'écran filmé ; mode sans voix (modeVoix === "sans-voix") → aucun effet calé sur des mots.
Éteint → identique.
Tests : éteint identique ; sans voix → [] ; allumé sobre/standard ; 9:16 et 16:9.
Vérifie : pnpm exec vitest run tests/moteurs/tutoriel-outil-rythme.test.ts puis pnpm exec tsc --noEmit
```

**38 · controle-deux-formats-v1**

```
Crée tests/briques/rythme-video/effets-deux-formats.test.ts. Aucun fichier de code.
Pour chaque entrée de CATALOGUE_EFFETS_RYTHME dont le fichier source existe : appelle sa fonction de géométrie (table locale id → fonction, à écrire dans le test) en 1080×1920 ET 1920×1080, à t = début, milieu, fin, pour la durée min et max.
Vérifie : dans la zone sûre (src/briques/formats-facecam/zones.ts) ; hors ZONE_VISAGE sauf portées camera et enveloppe-video ; hors bande des sous-titres ; texte ≥ 3 % de la hauteur ; aucun effet avec un seul ratio.
Un effet "a-venir" sans fichier : test marqué skip avec son id (pas d'échec).
Vérifie : pnpm exec vitest run tests/briques/rythme-video/effets-deux-formats.test.ts puis pnpm exec tsc --noEmit
```

**39 · controle-banc-reference-v1**

```
Crée tests/briques/rythme-video/donnees/mots-reference.ts et tests/briques/rythme-video/banc-reference.test.ts. Aucun fichier de code.
mots-reference.ts : 222,6 s de mots synthétiques déterministes (~2,6 mots/s, phrases de 6 à 14 mots, silences de 150 à 400 ms entre phrases), + fonction tronquer(dureeS).
Banc : planificateur de RYTHME-REFERENCE-v1 + densiteA + distribuerEffets, puis mesurerRythmeNiveau (src/briques/composition/rythme-mesure-niveaux.ts).
Attendus : dynamique 24-36 coupes/min, plan médian 1,6-2,4 s, tranche 1 ≥ 1,3 × moyenne ; standard 14-22 ; sobre 8-12 ; aucune coupe au milieu d'un mot ; mêmes coupes en 9:16 et 16:9 ; durées 5, 30, 60, 180 s sans exception ; pour les 9 générateurs, poses ⊂ effetsPermis ; neutre → aucune pose.
Vérifie : pnpm exec vitest run tests/briques/rythme-video/banc-reference.test.ts puis pnpm exec tsc --noEmit
```

---

## E. Risques et décisions qui restent à Williams

### Décisions (rien n'est allumé sans elles)

1. **Allumage** : chaque `rythmeVideo.<générateur>` et chaque `…_ACTIF` restent éteints. Ordre d'allumage proposé, après
   planches 9:16 et 16:9 regardées : facecam (standard) → demo-facecam → cas-concret → image-video → avocat (sobre) →
   tutoriel-outil → tableau-anime → facecam-animee.
2. **Niveau par défaut** de chaque générateur (B.3) — proposé : facecam standard, avocat sobre, cas-concret standard,
   tableau sobre, image-video standard, tutoriel sobre, demo-facecam standard, facecam-animee dynamique.
3. **Le bleu** : la charte 2026 l'interdit ; l'effet « plein écran bleu » est livré noir/terracotta. Bleu = changement de
   charte (`charte/axion-2026.ts`), hors de ce plan.
4. **Zoom d'impact au-delà de 115 %** et **mouvements continus au-delà de 3 %/s** : interdits par les plafonds actuels
   (ZOOM-PLAFOND-115-v21u, `GRAMMAIRE_MONTAGE`). La référence semble plus ample : à trancher sur planche.
5. **Bascule du téléphone au-delà de 35°** (`BASCULE_MAX_DEG`) et éventail au-delà de 12°.
6. **Logos de marques** : les 139 sont `a-valider`. Aucun ne sort en vidéo avant le geste « valide » de Williams ; usage
   des marques de tiers dans une vidéo commerciale = sa décision (mention `MENTION_MARQUES` de LOGOS-BASE).
7. **Mème** : la référence montre un « wasted » de jeu vidéo ; le plan le remplace par un tampon maison (« Raté »,
   « Perdu », « Échec »). Reprendre le visuel d'origine est exclu.
8. **Plan le plus court 0,2 s** : présent une fois dans la référence ; le plan le borne à 0,4 s (0,2 s une fois par minute
   au plus en dynamique). À confirmer.

### Exceptions de zone protégée possibles (à demander, jamais à prendre)

- **Fiche 30** : si le passage des demandes d'enveloppe exige `src/services/monteur-facecam.ts` → plus petit changement :
  transmettre un champ facultatif `enveloppes` déjà calculé, sans logique.
- **Fiche 32** : tout effet À L'INTÉRIEUR d'une plaquette v4 exigerait `VideoAnimeeV4.tsx` / `briques-v4.tsx` → non prévu ;
  le plan s'arrête aux calques hors plaquettes.
- `src/services/fabrication.ts` lignes 363-365 : **non nécessaire** (le niveau se déduit de `commande.dosageMotion`, déjà
  écrit par `avecDosageMotion`, l. 340).

### Risques techniques

1. **API de `RYTHME-REFERENCE-v1` inconnue à ce jour** (non publiée) : les fiches 01, 05, 27, 39 la lisent. Si ses noms
   diffèrent, seule `depuisPlanificateur()` (fiche 05) s'adapte ; aucune fiche ne modifie ses fichiers. Si REFERENCE pose
   déjà une courbe d'accroche ou un profil par générateur, les fiches 03 et 27 se réduisent à des tests de conformité
   (le relecteur le décide avant de lancer).
2. **Chemin des fichiers de `LOGOS-ANIMATIONS-v1` inconnu** : supposé sous `src/briques/motion/logos-marques/` ; les
   fiches 16 et 17 partent après sa fusion et lisent le vrai chemin.
3. **Quatre échelles de niveau** : risque de dérive si une fiche future en recopie une. La fiche 01 est la seule
   correspondance ; à verrouiller par son test.
4. **Coût du rendu** (zéro coût de service, mais du temps machine) : chaque effet `enveloppe-video`/`plein-cadre` est un
   rendu Remotion de plus. Les plafonds par minute (B.1) et la règle « > 60 % → rendu entier » (fiche 09) le bornent.
5. **Lisibilité en 16:9** : la face caméra horizontale laisse deux bandes latérales étroites ; un calque qui ne tient pas
   rend `null` (fiche 04) et l'effet est sauté — jamais rétréci sous 3 % de hauteur de texte.
6. **Flou maison par échos** : plus lourd à rendre qu'un vrai flou directionnel (jusqu'à 5 copies) ; limité aux phases
   d'entrée/sortie (≤ 0,5 s).
7. **Inventaire des interrupteurs** : une seule fiche (07) le touche ; une fiche qui ajouterait un `lireParametre` hors
   du service `rythme-video.ts` ferait rougir l'inventaire — c'est voulu.
