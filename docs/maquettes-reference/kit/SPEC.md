# SPEC — Kit réseaux v4.1 (à reproduire à l'identique en satori)

**Rédigé le 09/12/2026 par le directeur artistique (Opus) ; v4.1 le 09/12 au soir après les retours de Will** (couleurs exactes des pages, logo sur tous les visuels, cachet + logo dans les bannières, zones sûres téléphone + ordinateur, carte « ans de métier »). Remplace le style de la v1 rejetée (`../apercu/`).
**À montrer à Will AVANT tout code.** Le kit ne s'allume qu'après sa validation.

**Textes de marque : `../MESSAGES-MARQUE.md` fait foi** (directeur de marque, 09/12/2026). Chaque visuel à
texte porte trois étages : **qui** (prénom + étiquette), **ce que le dirigeant gagne** (l'accroche, une tâche
nommée), **pourquoi c'est sérieux** (le socle : société + offre + réseau national). Constantes de
`textes/accroche.ts` : `ACCROCHE` = « Devis, relances, factures : l’IA peut vous rendre du temps. » (variantes
par secteur au § 3.0 de MESSAGES-MARQUE, clé = 1er secteur de la personne, repli = générale) ;
`SOCLE_MARQUE` = `["Start-up française", "Formation et intégration de l’IA", "Partout en France", "Axion-IA.com"]` ;
`OFFRE_MARQUE` = `["Start-up française", "Journée IA", "Formation", "Intégration", "Partout en France"]`.

- Aperçu : `index.html` (deux sections, ELLE puis LUI ; cocher « Afficher les zones »).
- Source numérique qui fait foi : **`generer.mjs`**. Chaque visuel y est une suite d'appels aux **briques**
  (`fondHeros`, `prenom`, `etiquette`, `arche`, `cachet`, `carteDep`, `carteMetier`, `ruban`, `anneaux`,
  `anneauxLogo`, plus `logo`, `picto`, `texte`, `accroche`). Chaque brique = un composant `.tsx` de `rendu/briques.tsx`, mêmes
  paramètres, mêmes pixels. **Les nombres du § 4 sont copiés de `generer.mjs` ; en cas d'écart, `generer.mjs` gagne.**
- Captures de référence : `captures/<elle|lui>-<id>.png`, vraie taille. Le test visuel compare le PNG satori à
  ces captures (écart toléré : lissage des polices).
- Références : `../../gabarit/v4/maquette-collaboratrice.html` (ELLE), `maquette-collaborateur-homme.html` (LUI),
  charte `docs/charte/CHARTE-AXION-IA-COM.md` § 3, § 4, § 5.1, § 8 (D2, D5, D10, D12, D15, D20).

---

## 0. Contrat inchangé avec la session 59

L'API publique ne bouge pas : `kitDe`, `rendreVisuelKit`, `specVisuel`, `lirePersonneKit`, **`CLES_RESEAUX`
inchangée** (`facebook`, `instagram`, `linkedin`, `tiktok`, `google-business`). Nom de fichier :
`axion-ia-com-<réseau>-<id>-<prenom>.png`, **prénom seul** (fonction `nom()` de `zones.ts`, inchangée).

Ce qui change dans `zones.ts` / `types.ts` (registre des visuels, pas l'API) :

| Avant (socle) | Après (v4.1) | Note |
|---|---|---|
| `photo-profil-logo`, `photo-profil-texte` | `photo-profil` (**avec logo, par défaut**), `photo-profil-cachet` (logo + cachet) | `repere: "logo" \| "logo+cachet"` ; plus de version sans logo |
| `linkedin/banniere-ordinateur` + `banniere-telephone` | **les deux ids gardés**, même image `linkedin-banniere` | une composition valable sur les deux appareils (§ 4.2) |
| `facebook/banniere-ordinateur` (1640 × 624) + `banniere-telephone` (1640 × 924) | **les deux ids gardés**, même image **1640 × 924** | § 4.3 |
| `instagram/a-la-une` (1) | `a-la-une-moi`, `-secteurs`, `-journee`, `-avis`, `-contact` (5) | |
| `google-business/gbp-couverture` 1080 × 608 | **1024 × 576** | même 16:9 |
| `instagram/publication-epinglee`, `tiktok/publication-epinglee`, `gbp-logo`, `gbp-photo` | ids et tailles inchangés | logo ajouté là où il manquait |

Zones (`recadrages`, `masquees`, nouvelles `apercus`) : § 4.0. L'aperçu les trace.

---

## 2. Couleurs : STRICTEMENT celles des pages (aucun bleu)

**Relevé du 09/12/2026** : `getComputedStyle` dans Chromium sur `gabarit/v4/maquette-collaboratrice.html` (ELLE)
et `maquette-collaborateur-homme.html` (LUI), à 1440 px et 390 px. Ce sont les valeurs **calculées**, pas celles
des déclarations : dans les pages, la règle finale `:root[data-palette="elle"],:root[data-palette="lui"]
{--p-fond:#faf8f3;--p-nuit:#2a2520;--p-encre:#1a1815}` rend prénom, carte ville et texte sur or/anis
**identiques dans les deux familles**. Les teintes `#fff3e6`, `#f7f9ee`, `#24131d`, `#15201a`, `#2a0d22`, `#0e2217`,
`#f2c867`, `#d6df7a` de la v4 **ne sont plus utilisées** (elles n'apparaissent pas à l'écran sur les pages).

**Propre à chaque famille** (constante du kit `FAMILLES_KIT`) :

| Jeton | ELLE (collaboratrice) | LUI (collaborateur) | Où dans les pages → où dans le kit |
|---|---|---|---|
| `vif` | `#8c1d5e` prune | `#1c5b38` vert profond | `--p-vif` (section `.vif.v2`, rivière `.rv-r`) → anneau intérieur, fond « Journée IA » |
| `solaire` | `#e5a419` or | `#bcc93c` anis | `--p-solaire` (`.sous`, `.b-sol`, `.fs` silhouette) → étiquette, ruban secteurs/offre, silhouette, anneau extérieur (aplat), pastille Google, fond « Secteurs » |
| `tendre` | `#ffcfb0` | `#d4efb4` | `--p-tendre` (`.fd` des pictos) → enveloppe du picto Contact |
| `hA` (lueur) | `rgba(140,29,94,.82)` | `rgba(28,110,66,.88)` | `.vif.hero` 62 % 80 % at 0 % 104 %, fin 74 % |
| `hA2` | `rgba(140,29,94,.451)` | `rgba(28,110,66,.484)` | `color-mix(hA 55 %)`, 34 % 50 % at 0 % 18 % |
| `hB` | `rgba(229,164,25,.34)` | `rgba(188,201,60,.30)` | 38 % 44 % at 46 % −10 % |
| `hC` | `rgba(178,63,22,.78)` | `rgba(178,63,22,.66)` | 46 % 62 % at 90 % 24 % (brique, intensité propre à chaque page) |

**Commun aux deux familles** (comme dans les pages) : mocha `#2a2520` (fond héros, `--p-nuit`, traits des pictos,
pilule sur fond or/anis), encre `#14100e` (liseré de l'anneau), orange brique `#b23f16` (cachet, carte « ans de
métier », ruban socle, point de la ville), corail `#eb8560` (feutre du prénom), ivoire `#faf8f3` (prénom, carte
ville, disques des pictos, fond photo Google), ivoire chaud `#f7f3ea` (liseré, cœur du cachet), sable `#f0e9da`
(accroche), texte `#1a1815` (sur or/anis et carte ville), mandarine `#ff8a4c` (pictos, lueur photo Google),
ombre `--sh` = `0 22px 44px −26px rgba(26,24,21,.7)` (× k).

**Fonds « À la une » = sections des pages** : Moi = `.vif.hero` ; Secteurs = `.sol` calculé (solaire + trame foncée
`rgba(36,19,29,.086)` + blanc .35 à 98 % 0 %) ; Journée IA = `.vif.v2` (vif + brique .5 à 100 % 20 % + hB à
40 % 0 %) ; Avis = brique + hA + hB ; Contact = `.grad.ctc` (mocha + hC 50 % 72 % at 100 % 20 % + hA 44 % 58 % at
0 % 104 % + hB 34 % 40 % at 70 % 112 %).

**Contrôle** (à garder en test) : aucun HTML/PNG LUI ne contient une valeur ELLE (`8c1d5e`, `e5a419`, `ffcfb0`,
`140,29,94`, `229,164,25`) et inversement (`1c5b38`, `bcc93c`, `d4efb4`, `28,110,66`, `188,201,60`). Vérifié sur les
36 visuels le 09/12 : 0 occurrence croisée.

---

## 3. Les briques (une brique = un composant, identique sur tous les visuels)

Unités : pixels du fichier, origine en haut à gauche. Tout élément est `position:absolute` + `display:flex`.

**3.1 `fondHeros(W, H, F, { base, lueurs, pas, trame })`** — UN `<svg>` `W×H` en `left:0; top:0` :
`<rect fill=base>` (défaut mocha) ; puis, par lueur, une `<ellipse cx=cx·W cy=cy·H rx=rx·W ry=ry·H>` remplie
d'un `radialGradient` (bbox) : stop 0 = couleur, stop 0,72 = même couleur alpha 0. Lueurs par défaut (copie du
`.vif.hero` des maquettes) : `hC (0.9, 0.24, 0.46, 0.62)`, `hA (0, 1.04, 0.62, 0.8)`, `hA2 (0, 0.18, 0.34, 0.5)`,
`hB (0.46, −0.1, 0.38, 0.44)`. Enfin la **trame** : `<pattern width=pas height=pas>` avec un cercle
`r = max(1, pas/8)` `fill = rgba(255,255,255,.075)` (sur fond clair : `rgba(36,19,29,.085)`) ; pas = 8 (défaut),
10 (Instagram, GBP photo), 12 (verticaux 1920).


**3.2 `prenom(P, F, x, y, T)`** — colonne `paddingBottom 0.1T`. Texte `« ${nom}, »` Manrope **800**, `T` px,
`lineHeight .9`, `letterSpacing −0.045em`, couleur **`#faf8f3`** (h1 des pages, deux familles), sans retour à la ligne.
Feutre : boîte absolue `left −2 %`, `width 104 %`, `bottom −0.04T`, `height 0.14T`, tracé des pages
`M4 12C60 4 120 16 180 8s90 2 116 4`, trait corail `#eb8560`, épaisseur `max(5, 0.052T)`, bouts ronds.
**Ajustement** : si le prénom mesuré dépasse la largeur max du visuel (§ 4), `T = floor(T × largeurMax / largeurMesurée)`,
plancher 0,6 T. Prénom composé : jamais de coupure.

**3.3 `etiquette(P, F, x, y, t)`** — pilule `« ${collaboratrice|collaborateur} Axion-IA.com à ${lieuCourt} »`
(`.sous`), fond `F.solaire`, texte **`#1a1815`**, Manrope **700**, `t` px, `lineHeight 1.12`, `letterSpacing −0.02em`,
padding `0.28t 0.7t 0.32t`, rayon 999, `rotate(−2deg)`, ombre `--sh`. Même ajustement que le prénom.

**3.4 `arche(x, y, w, h, k)`** — `.arche.plein` : boîte `overflow:hidden`, rayons `w/2 w/2 32k 32k`, ombre `--sh × k` ;
`<img>` photo `w×h`, `object-fit: cover`, `object-position: 50% 20%` (cadrage des pages). ⚠ satori : si
`objectPosition` n'est pas pris, recadrer côté serveur (sharp) au ratio `w:h`, ancrage haut 20 %.

**3.5 `cachet(P, cx, cy, d, rot, { texte })`** — disque `d×d` centré en `(cx, cy)`, `rotate(rot)`, ombre
`0 16u 30u −12u rgba(30,6,0,.75)` avec `u = d/104`. Dedans, un `<svg viewBox="0 0 104 104">` : disque
`r 52 #b23f16`, disque `r 14 #f7f3ea`, le **A** (tracé `M45 59 52 44l7 15M47.5 54.5h9`, trait brique 3, bouts
ronds). Texte circulaire `« Réseau Axion-IA.com · ${lieuCourt} · »` : **une `<div>` par lettre** (satori ne
sait pas `textPath`), Manrope 800 blanc, taille `fs = 9.98u` ; la lettre i est centrée à l'angle
`a = ((cumul + l_i/2) / total) × 360° − 90°` (départ à gauche, sens horaire), au rayon `36u + 0.36 fs`,
`rotate(a)` ; `l_i` = avance du glyphe (dans `generer.mjs` : table approchée `larg()` ; en code : **avance
réelle lue dans le TTF** via `opentype.js`, meilleure). Variante `texte:false` (Google) : pas de lettres,
cercle pointillé ivoire `r 44`, trait 1,6, tirets `2 4`.


**3.6 `carteDep(P, F, x, y, w, h, k, rot, { label })`** — carte ville (`.t1`) : fond **`#faf8f3`**, rayon `26k`,
padding `14k`, ombre `--sh × k`, `rotate(rot)`, colonne centrée : silhouette (`fill = stroke = F.solaire`, trait 3
arrondi) + point ville (cercle `r 11 #b23f16`, cœur `r 4 #f7f3ea`) ; libellé `« ${lieuCourt} · ${code} »`
Manrope 800 `17k` **`#1a1815`**, marge haute `6k`. `label:false` pour Google. (Rivière `.rv-r` des pages : omise,
pas de donnée pour 96 départements.)

**3.7 `carteMetier(P, x, y, w, h, k, rot)`** — **remplace `carteChiffre`** (« 69 / Rhône » doublonnait « Lyon · 69 »).
Carte orange brique des pages (`.t2`) : fond `#b23f16`, texte blanc, rayon `26k`, ombre `--sh × k` ; colonne centrée :
**`metier`** Manrope 800 `88k`, `lineHeight .85`, `letterSpacing −0.05em` ; puis **« ans de métier »** Manrope 700
`17k`, marge `8k`. **Si `metier` est vide : la carte n'est pas dessinée** et le visuel prend sa composition
« sans métier » (§ 4, lignes « sans métier » ; aperçus `*-sans-metier`). Jamais de chiffre inventé.

**3.8 `ruban(x, y, w, h, rot, fond, couleur, items, t, { decalage, texte })`** — bande `overflow:hidden`, fond
plein, ombre douce, `rotate(rot)`, Manrope 800 `t` px. Ligne : items répétés 3 fois, séparés par un **point rond**
de `0.42t` (couleur du texte, marges `0.9t`) ; décalée de `−decalage` px (la bande « continue » hors champ).
- **Ruban secteurs** : fond `F.solaire`, texte `#1a1815`, items `[...secteurs, "Journée IA", "Formation", "Intégration"]`.
- **Ruban socle** (`rubanSocle`, ex-« ruban lieu ») : fond `#b23f16`, texte blanc, items `SOCLE_MARQUE`
  (« Start-up française · Formation et intégration de l’IA · Partout en France · Axion-IA.com »). Le lieu reste
  dit par l'étiquette, le cachet et les cartes ; ce ruban dit la SOCIÉTÉ et le RÉSEAU NATIONAL (MESSAGES-MARQUE § 1).
- **Ruban offre** (visuels à un seul ruban : LinkedIn, TikTok) : `ruban(…, F.solaire, #1a1815, OFFRE_MARQUE, …)`,
  à la place du ruban secteurs : sur ces deux visuels, la société et ses offres passent avant les secteurs.
- Ordre de dessin : ruban socle **sous** tout le reste, ruban secteurs **au-dessus** de tout (comme la maquette).
- `texte:false` (Google) : bandes pleines sans lettres.


**3.9 `anneaux(F, cx, cy, R)`** — photo ronde à DOUBLE ANNEAU. `<svg viewBox="0 0 1080 1080">` mis à `2R` :
disque `r 540` **aplat `F.solaire`** (plus de dégradé `solaireClair` : cette teinte n'existe pas dans les pages) ;
disque `r 504` encre `#14100e` ; disque `r 494` `F.vif` ; disque `r 460` `#f7f3ea`. Photo ronde `rayon 452·R/540`,
`object-fit cover`, `object-position 50% 20%`.
**`anneauxLogo(F, cx, cy, R)`** = `anneaux` + `logo` centré en x sur `cx`, centre vertical `cy + 350·R/540`,
largeur `660·R/540` (à 1080 : pilule 660 × 280, de y 750 à 1030). Point de la pilule le plus loin du centre :
538 < 540, donc **tout le logo reste dans le cercle** que montrent les réseaux ; le haut de la pilule (750) est sous
le menton (≈ 560 sur la photo d'exemple) : **visage dégagé**. À 110 px d'avatar, la pilule fait 67 × 29 px et le
mot « Axion-IA » ≈ 45 px de large : lisible (vérifié dans l'aperçu « Vue à 110 px »).

**3.10 `logo(x, y, w)`** — `img/axion-ia-logo-vectoriel-couleur.svg` du gabarit (= `public/images/…`) **octet pour
octet** (vérifié `cmp` le 09/12) : pilule blanche à liseré orange, ratio 1229:521, `h = round(w × 521 / 1229)`,
jamais pivoté, recoloré, redessiné ni ombré. **Présent sur TOUS les visuels** (retour de Will du 09/12) :
photo de profil, bannières, couvertures, publications, « À la une », TikTok, Google. La pilule blanche porte son
propre fond : elle se pose sur mocha, or, anis, prune, vert ou brique comme un autocollant (écart charte § 3,
voir § 7). Le texte « Axion-IA.com » en Manrope (`pied`) ne remplace plus jamais le logo.
Largeurs minimales retenues : 188 px (Facebook, ≈ 94 px à l'écran sur ordinateur), 206 px (LinkedIn, ≈ 71 px sur
téléphone), 200 px (Google couverture), 220–280 px (verticaux).

**3.11 `picto(nom, F, taille)`** — symboles `ill-*` des pages, classes résolues en couleurs calculées : `.fs` =
`F.solaire`, `.ft` = brique, `.fm` = mandarine, `.fd` = `F.tendre`, traits `.fz.sn` = `#2a2520`. Secteurs =
`ill-btp`, Journée IA = `ill-journee`, Contact = `ill-env`, Avis = étoile agrandie + 2 petites étoiles.

**3.12 Composition logo + cachet** (bannières et couvertures) — le **logo** identifie la marque, le **cachet**
dit « réseau national, présent à <ville> ». Règle : logo **en haut**, plus grand, droit ; cachet **plus bas**,
plus petit (≈ 0,6 × la largeur du logo), penché −10/−12°, jamais collé au logo (écart ≥ 20 px) ni posé sur lui.
LinkedIn : logo en haut à droite de la zone sûre, cachet dessous. Facebook : logo en tête de la colonne de droite,
cachet au pied de l'arche (coin opposé). Google : logo **seul** dans la case « logo » ; couverture et photo d'équipe sans logo (photo réelle, aucun mot), cachet sans lettres en bordure (§ 4.7).

---

## 4. Les visuels

Ordre de dessin = ordre des appels dans `generer.mjs`. `F` = famille. Les coordonnées exactes sont dans
`generer.mjs` (qui fait foi) ; ce paragraphe donne les zones et les règles.

### 4.0 Règles réelles des réseaux et ZONE SÛRE COMMUNE (relevé du 09/12/2026)

Aucun réseau ne publie de zone sûre au pixel près pour les profils ; valeurs retenues = recoupement des guides
(Brandwatch, HubSpot, Snappa, ContentStudio, RightBlogger, ManyPixels, Semrush, aide Google Business) et des
consignes de Will. **À vérifier sur un vrai téléphone dès la mise en ligne** (l'aperçu les simule).

| Réseau | Fichier | Sur ordinateur | Sur téléphone | Zone sûre commune (prénom, étiquette, logo, cachet) |
|---|---|---|---|---|
| LinkedIn bannière | 1584 × 396 | image entière ; photo de profil ≈ Ø 300 en bas à gauche, centre (197, 350) | recadrée sur les côtés : `x 228–1356` (1128 × 396) ; photo Ø 300 au centre-gauche, centre (424, 347) | `x 244–1340, y 14–180` **et** `x 560–1340, y 180–300` |
| Facebook couverture | **1640 × 924 (un seul fichier pour les deux)** | bande centrale `y 150–774` (ratio 820 × 312) ; photo ≈ Ø 336, centre (232, 744) | image entière (ratio 640 × 360) ; photo ≈ Ø 546, centre (340, 827) | `x 500–1620, y 170–620` |
| Google Business couverture | 1024 × 576 | hypothèse : recadrage 3:2 centré `x 80–944` | hypothèse : recadrage 2:1 centré `y 32–544` | `x 112–912, y 56–520` |
| YouTube | — | — | — | pas de visuel YouTube dans le kit ; s'il est ajouté : fichier 2560 × 1440, zone sûre **1546 × 423** centrée |
| Instagram publication | 1080 × 1440 | grille 3:4 entière | idem | `x 80–1000, y 96–1344` |
| TikTok publication | 1080 × 1920 | — | interface : haut 150, bas 400, droite 150 | `x 60–930, y 250–1520` |

Tout ce qui sort de la zone sûre est **décor** (rubans, cartes, lueurs) : il peut être coupé sans perte.
`index.html` montre pour chaque bannière / couverture le visuel entier puis **« Sur ordinateur »** et
**« Sur téléphone »** côte à côte (recadrage simulé + rond de la photo de profil posé à sa place, avec la vraie
photo de profil du kit). Les données sont dans `zones.apercus` du manifeste.

### 4.1 Photo de profil — 1080 × 1080 (LinkedIn, Facebook, Instagram, TikTok)

| id | Contenu |
|---|---|
| `photo-profil` (**par défaut**) | `fondHeros` · `anneauxLogo(540, 540, 540)` |
| `photo-profil-cachet` | idem · `cachet(822, 262, d 250, −12°)` (en haut à droite, hors visage) |

`photo-profil-logo` disparaît (c'est maintenant `photo-profil`). Conseil du parcours : « La version avec le logo est
celle par défaut. »

### 4.2 LinkedIn — bannière 1584 × 396 (ids `banniere-ordinateur` et `banniere-telephone`, même image)

`prenom(300, 22, T 140)` (largeur max 820) · `etiquette(566, 186, t 32)` (largeur max 760, à droite de la photo
du téléphone) · `logo(1130, 26, w 206)` · `cachet(1238, 200, d 120, −12°)` · ruban offre `(−60, 322, 1720×54, +2.2°, t 24)`
(penché vers le bas à droite pour passer sous les cartes). Colonne `x > 1356` (ordinateur seulement, décor) :
avec métier `carteDep(1384, 20, 180×172, k .85, +3°)` + `carteMetier(1388, 204, 176×112, k .85, −3°)` ;
**sans métier** `carteDep(1380, 34, 188×250, k .95, +3°)`.

### 4.3 Facebook — couverture 1640 × 924 (ids `banniere-ordinateur` et `banniere-telephone`, même image)

L'ancien fichier 1640 × 624 est supprimé : le 1640 × 924 couvre les deux appareils. Tout l'essentiel dans la bande
`y 150–774` vue sur ordinateur, à droite des deux photos de profil.
`fondHeros` · ruban socle `(−60, 766, 1760×58, +1.6°)` · `arche(1140, 190, 270×380)` · avec métier
`carteDep(1430, 268, 186×196, +3°)` + `carteMetier(1432, 478, 184×122, −2°)`, **sans métier**
`carteDep(1426, 300, 190×262, +3°)` · `logo(1428, 172, w 188)` · `prenom(520, 204, T 148)` (largeur max 610) ·
`etiquette(516, 384, t 34)` · accroche `(522, 470, w 540)` 34 px sable · `cachet(1150, 560, d 120, −12°)` ·
ruban secteurs `(−60, 646, 1760×66, −2.4°)`. Bandes `y 0–150` et `774–924` : fond et rubans (téléphone seulement).

### 4.4 Instagram — publication à épingler 1080 × 1440

Inchangée sauf : carte métier à la place de la carte « 69 » (`carteMetier(774, 610, 222×200, k 1.3, +4°)`, cachet
en haut à droite `(784, 214, d 196)`) ; **sans métier** : le cachet descend à la place de la carte `(870, 690, d 230)`.
Logo `(84, 92, w 230)`.

### 4.5 Instagram — 5 couvertures « À la une » 1080 × 1920

Communs : anneau pointillé `r 350` centré `(540, 960)` ; pilule `« ${nom} · ${lieuCourt} »` y 330 (fond `F.solaire`
texte `#1a1815` ; sur fond or/anis : fond mocha `#2a2520` texte `#faf8f3`, comme `.sol .pil` des pages) ; mot
Manrope 800 104 px à y 1420 (ivoire, ou `#1a1815` sur or/anis) ; **logo centré `(540, 1620)`, w 280, sur les 5**.
Fonds : § 2. Centre : Moi = `anneaux(540, 960, R 330)` ; autres = disque `#faf8f3` Ø 600 + picto 380.

### 4.6 TikTok — publication à épingler 1080 × 1920

Inchangée sauf carte métier `(668, 880, 236×206, k 1.3, +4°)` + cachet `(700, 380, d 196)` ; **sans métier** :
cachet `(790, 1000, d 230)`. Logo `(62, 252, w 220)`. Tout dans `x 60–930`.

### 4.7 Google Business — les visuels de la FICHE OFFICIELLE d'Axion-IA.com (refaits le 09/12, `../GOOGLE-BUSINESS-AUDIT.md`)

**Aucune fiche Google au nom d'un collaborateur** (Google exclut « les agents de génération de prospects pour les
sociétés »). Les trois ids restent (contrat API) mais changent d'usage : ils servent la fiche « Axion-IA.com »,
publiés **par Axion-IA.com**. Seul `gbp-photo` est montré au collaborateur (sa photo d'équipe, publiée avec son accord) ;
`gbp-logo` et `gbp-couverture` sont des visuels de la console, pour Will (une seule couverture sera choisie).

| id | Taille | Contenu (`generer.mjs`, bloc `GOOGLE`) | Texte sur l'image |
|---|---|---|---|
| `gbp-logo` | 720 × 720 | `fondHeros` · `anneauCercle` (or/anis 26 px au bord, liseré encre 6, prune/vert 20) · `logoCentre(360, 360, w 520)` — coin le plus loin de la pilule à 283 px du centre, anneau intérieur à 307 | **le logo officiel seulement** (c'est la case « logo ») |
| `gbp-couverture` | 1024 × 576 | `photoPleine` (photo réelle, `cover`, ancrage `50% 2%`, **aucun filtre**) · `filetFamille(h 26)` en pied (brique / vif / solaire) · `cachet(190, 462, d 104, −10°, texte:false)` | **aucun** |
| `gbp-photo` | 1200 × 900 | `photoPleine` (ancrage `50% 0%`) · `filetFamille(h 30)` · `cachet(1078, 766, d 140, +10°, texte:false)` | **aucun** |

Pourquoi ce dépouillement : Google veut des photos qui « représentent la réalité », « sans retouche importante ».
Une composition (arche, cartes, rubans, fond à lueurs) risque le refus ou le remplacement par une photo d'internaute.
La marque tient par le logo (case logo, affiché à côté de chaque photo sur Maps et la recherche), le filet de couleur
et le cachet sans lettres ; ni prénom, ni ville, ni accroche.

Recadrages (constatés, non publiés par Google) : Maps téléphone ≈ 2:1 → `y 32–544` ; recherche ordinateur ≈ 3:2 →
`x 80–944` ; **zone commune du visage `x 224–800, y 32–544`** (zone sûre tracée). Le cachet de la couverture est dans
les deux recadrages et hors de la zone du visage ; le filet de pied est perdu sur téléphone, sans dommage.
Photo d'équipe : vignette carrée possible → zone sûre `x 150–1050`.

Satori : `object-fit: cover` + `object-position` ; si `objectPosition` n'est pas pris, recadrer côté serveur (sharp)
au ratio, ancrage haut. En mode contrôle (`gbp-couverture`, `gbp-photo`) le décor masqué laisse la photo seule ;
le test « image entièrement blanche » ne vaut plus pour `gbp-logo` (il porte le logo).
Plancher Google : 10 Ko ; plafond 5 Mo (PNG mesurés : 0,32 Mo, 0,71 Mo, 1,2 Mo).

Aperçus simulés « Sur Google Maps, téléphone » et « Sur la recherche Google, ordinateur » : section `#google` de
`index.html` (bascule Elle / Lui), captures `captures/<fam>-google-apercus-<ordinateur|telephone>.png`.

---

## 5. Polices et textes

- Manrope **800** (prénom, mots, rubans, cachet, chiffres) et **700** (étiquette, accroche, pied). 800 manque
  dans `public/fonts/` : lot S0 l'ajoute (plan E5). **Sans 800, le rendu n'est pas conforme** : ne pas replier sur 700.
- `œ` (« second œuvre ») et `’` doivent être dans le TTF chargé : le vérifier dans le test.
- Mots interdits dans tout visuel : liste complète au § 2 de `../MESSAGES-MARQUE.md` (dont « indépendant »,
  « apporteur d'affaires », « freelance », « mise en relation », « L'IA utile… », « ! », « depuis 2023 », prix,
  délai, résultat chiffré, financement). Toujours « Axion-IA.com ». Le logo officiel n'est pas un « mot » : il est sur tous les visuels.
  Vouvoiement (seule phrase : l'accroche, impersonnelle). ≤ 25 mots par visuel hors rubans.
- Aucune mention « photo d'exemple » dans un visuel (seulement dans la page d'aperçu).

---

## 6. Ce que satori ne sait pas faire, et la parade retenue

| Besoin | Problème satori | Parade (déjà appliquée dans les maquettes) |
|---|---|---|
| Texte circulaire du cachet | pas de `<textPath>` ; le texte dans un SVG en ligne n'a pas les polices | une `<div>` par lettre, position + `rotate` calculés (§ 3.5) |
| Lueurs `radial-gradient(46% 62% at …)` | tailles explicites mal gérées, `color-mix` absent | un `<svg>` de fond : ellipses + `radialGradient` ; couleurs pré-mélangées (`hA2`) |
| Trame de points `radial-gradient … 0 0/8px 8px` | répétition de fond incertaine | `<pattern>` SVG dans le même `<svg>` de fond |
| Animations (cachet qui tourne, ruban qui défile, feutre qui se trace) | image fixe | état final figé |
| `object-position` de la photo | support partiel selon version | recadrer la photo côté serveur (sharp) au ratio de l'arche, ancrage haut |
| Rivière sur la silhouette (maquette) | aucune donnée pour 96 départements | omise ; point brique de la ville seulement |
| `rotate:` (propriété CSS seule) | non lue | `transform: rotate()` partout |
| `vector-effect` du feutre | ignoré par resvg | épaisseur `max(5, 0.052T)` calée sur `preserveAspectRatio="none"`, écart invisible |

Rien d'autre d'impossible : flexbox seul (aucun grid), `position:absolute`, rayons, `overflow:hidden`,
`box-shadow`, `<img>` en data URL, SVG en ligne.

---


---

## 7. Écarts à signaler à Will

1. **Google Business — tranché par l'audit, reste ta validation** : `../GOOGLE-BUSINESS-AUDIT.md` établit qu'**un
   collaborateur ne peut pas avoir de fiche Google à son nom** (Google exclut les agents de génération de prospects).
   Les trois visuels Google sont donc **refaits pour la fiche officielle** « Axion-IA.com » (§ 4.7) : logo officiel en
   case « logo », photo réelle sans mot en couverture et en photo d'équipe, cachet sans lettres, ni prénom ni ville.
   À valider : le recyclage (recommandé) plutôt que le retrait, et l'option « logo aux couleurs de la famille »
   (Elle / Lui) — la fiche n'a qu'**un** logo : en choisir un, ou demander une variante neutre mocha / brique.
2. **Charte § 3** (logo seulement sur mocha/encre) : le logo est maintenant aussi posé sur or, anis, prune, vert et
   brique (« À la une ») — sous sa forme officielle de pilule blanche, qui porte son propre fond. À consigner en
   § 17 de la charte si tu valides.
3. **Charte § 13.5** (« un détail du § 8 au plus par visuel ») : toujours dépassé, comme le héros validé des pages.
4. **Recadrages** : LinkedIn, Facebook et Google ne publient pas de zone sûre au pixel ; les valeurs du § 4.0 sont
   un recoupement (les guides divergent : de 15 à 40 % rognés sur les côtés en téléphone pour LinkedIn). Notre
   zone sûre prend l'hypothèse prudente. Le diamètre de la photo de profil Facebook sur téléphone (≈ 1/3 de la
   largeur) est la valeur la moins sûre : à contrôler sur un vrai téléphone.
5. **Carte « ans de métier »** : la donnée vient de « Ma page » si la personne la renseigne ; à défaut, la carte
   disparaît (aucun chiffre inventé). Le champ `metier` est à ajouter à `PersonneKit` (§ 1).
6. **LinkedIn et Facebook** : une seule composition par réseau sert aux deux ids (ordinateur, téléphone).
