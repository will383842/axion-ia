# Charte Axion-IA.com : le document unique

**Version 1.0, 05/12/2026.** Ce document fait foi pour le site, les e-mails, les PDF, les visuels réseaux sociaux, les vidéos et le Studio. Il remplace toutes les autres chartes (liste en § 15).

- Copie dans le dépôt du site : `docs/charte/CHARTE-AXION-IA-COM.md`.
- Original : dans le dépôt interne des plans.

La copie du site est **publique**, car le dépôt du site est public. Elle est identique à celle-ci, sauf la liste nominative des documents internes remplacés (§ 15). Une modification se fait dans les deux à la fois.

**Références visuelles** (maquettes du dépôt interne, `pages-collaborateurs/gabarit/`) :

- `final/maquette-hub.html` et `final/maquette-contact.html` : base de l'ambiance. Will les juge « parfaites ».
- `v4/maquette-collaboratrice.html` et `v4/maquette-collaborateur-homme.html` : validées. Elles fixent les familles d'appoint et le jaune or.

Quand ce document se tait, on suit ce que font ces quatre maquettes.

---

## 0. Règle d'or : « Axion-IA.com »

On écrit **Axion-IA.com**, jamais « Axion-IA » seul, ni « Axion IA », « AxionIA » ou « axion-ia ».

- Pages, titres, e-mails, PDF, visuels, vidéos, réseaux : toujours « Axion-IA.com ».
- Seule exception : la raison sociale légale, **AXION IA SAS**. Elle s'écrit telle quelle dans les mentions légales, CGV, factures, conventions et documents Qualiopi.
- Dans une adresse (URL, e-mail), on garde le domaine en minuscules : `axion-ia.com`.
- Le trait d'union est un trait normal (`-`) dans le texte et les métadonnées. Pour empêcher une coupure en fin de ligne, on enveloppe le nom dans `<span class="nw">` (`white-space: nowrap`), comme dans les maquettes v4. On n'utilise pas le trait d'union insécable U+2011 : il trompe la recherche et les lecteurs d'écran.
- Voix off : on prononce « Axion I A point com ». Les fichiers de prononciation du Studio gardent la variante parlée.
- ⚠️ Le site n'a pas encore basculé : `src/lib/brand.ts` porte `name: "Axion-IA"`. La bascule du nom sur tout le site est un **chantier à part**. En attendant, toute page neuve ou refaite écrit « Axion-IA.com » dans son texte.

---

## 1. Principe n° 1 : pages visuelles d'abord

> « Toutes nos pages vont être très visuelles, pas trop textuelles, jouer sur les couleurs pour vraiment être visuel. » (Will, 05/12/2026)

Une page Axion-IA.com se **regarde** avant de se lire. Le texte utile au référencement reste présent, mais il ne prend jamais le dessus sur la page. Les chiffres ci-dessous ont été **mesurés** sur les maquettes de référence. Ils servent de plafond.

### 1.1 Règles mesurables

| #   | Règle                                                                                                                                                                                                                                                                                                          | Mesure dans les maquettes                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| V1  | **Paragraphe : 40 mots au plus**, soit **4 lignes au plus** à l'écran large. Largeur de 46 à 62 caractères (`max-width: 46ch` à `62ch`).                                                                                                                                                                       | Plus long paragraphe : hub 42 mots, v4 41 mots, contact 34 mots                                      |
| V2  | **Paragraphe typique : 15 mots au plus.** La moitié des paragraphes d'une page en font moins de 15.                                                                                                                                                                                                            | Médiane : hub 7 mots, contact 8,5, v4 13                                                             |
| V3  | **60 mots au plus avant un élément visuel.** Au-delà de 60 mots de texte continu, on place une carte, un chiffre clé, une icône, une photo, un bandeau ou un schéma.                                                                                                                                           | Aucun bloc de plus de 42 mots sans visuel dans les maquettes                                         |
| V4  | **La moitié au moins de chaque écran est visuelle.** Sur toute hauteur d'écran (360 × 740 et 1440 × 900), au moins 50 % de la surface est occupée par des aplats de couleur, cartes, chiffres, icônes, illustrations, photos, bandeaux ou schémas. Le texte courant sur fond uni en occupe moins de la moitié. | Héros hub : aplat brique + arches + autocollant ; héros v4 : arche du portrait + tuiles              |
| V5  | **Les fonds alternent.** Deux sections de texte qui se suivent n'ont jamais le même fond. Des sections de cartes colorées peuvent se suivre sur ivoire : cartes, puis « Rejoindre », puis FAQ, comme à la fin du hub. Jamais plus de trois sections de suite sur le même fond.                                 | v4 : 15 sections, jamais deux fonds identiques à la suite                                            |
| V6  | **Une idée = un chiffre clé ou une icône.** Chaque carte, chaque argument, chaque étape porte un pictogramme, un chiffre géant ou une pastille.                                                                                                                                                                | Hub : pastilles de services, chiffres « 12 · 11 villes » ; v4 : frise numérotée, pictos des secteurs |
| V7  | **Listes et cartes plutôt que paragraphes.** Une énumération de 3 éléments ou plus devient une liste, une grille de cartes ou une frise, jamais une phrase à virgules.                                                                                                                                         | Hub : grille de cartes de personnes ; v4 : parcours en frise                                         |
| V8  | **Titres courts.** H2 : 6 mots en moyenne, **8 mots au plus**. H1 : une ligne d'accroche, plus éventuellement une étiquette.                                                                                                                                                                                   | H2 du hub : 2 à 5 mots ; v4 : 3 à 9 mots                                                             |
| V9  | **Réponse courte en tête** (pour Google et les IA). Juste sous le H1 : une réponse de **40 mots environ**, en texte normal (`.reponse`, `data-answer`), 52 caractères de large au plus, corps 1 à 1,25 rem. Elle n'est **ni encadrée ni sur un aplat**. Sur téléphone, elle ne dépasse pas 6 lignes.           | `.reponse` du hub : `max-width: 52ch`                                                                |
| V10 | **Volume de texte visible**, hors contenu replié : environ 1 200 mots pour une page hub ou service, environ 1 700 pour une page de personne, environ 350 pour une page de contact. Le reste va dans des blocs repliables.                                                                                      | Hub 1 176 · v4 1 669 · contact 330 mots visibles                                                     |
| V11 | **Le contenu SEO reste présent, mais replié** : FAQ en `<details name="faq">` (dont le JSON-LD reprend le texte au mot près), cartes, blocs « En savoir plus » repliables. Il ne s'efface pas : il cesse d'écraser la page.                                                                                    | Hub : 5 `<details>` ; v4 : 4                                                                         |
| V12 | **Deux boutons au plus par écran** : le principal en orange brique, le secondaire en contour.                                                                                                                                                                                                                  | v4 : « Écrire à Camille » + « Réserver une visio »                                                   |

### 1.2 À faire / à éviter

| À faire (exemple pris dans les maquettes)                                                                                           | À éviter                                       |
| ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Héros sur un grand aplat orange brique, avec une mosaïque d'arches et un autocollant safran « 12 collaborateurs · 11 villes » (hub) | Héros blanc avec un titre et trois paragraphes |
| Promesse en une ligne, puis 4 pastilles de services (hub)                                                                           | Un paragraphe de présentation de 120 mots      |
| Chiffres géants (jusqu'à 10 rem, graisse 800) sur une tuile or, pêche ou brique (v4)                                                | Des chiffres noyés dans une phrase             |
| Parcours en frise numérotée, avec un picto par étape (v4)                                                                           | « Après X, elle a rejoint Y, puis… »           |
| Avis en notes adhésives légèrement inclinées (v4, GAB-7)                                                                            | Avis en bloc de citation gris                  |
| Bandeau incliné qui défile, avec les métiers (v4)                                                                                   | Liste de métiers séparés par des virgules      |
| FAQ repliable : 4 questions, réponses courtes (hub, v4)                                                                             | FAQ dépliée de 15 questions                    |
| Une section sur deux en aplat : encre, puis ivoire, puis brique, puis ivoire (hub)                                                  | Dix sections blanches à la suite               |
| Carte de France plein bord sur fond encre (hub)                                                                                     | Liste de villes en texte seul                  |
| Étiquette de rôle en pilule jaune or inclinée : « collaboratrice Axion-IA.com à Lyon » (v4)                                         | Sous-titre gris en petites capitales           |

### 1.3 Grille de contrôle d'une page neuve ou refaite

Cocher chaque case avant de livrer :

- [ ] « Axion-IA.com » partout : aucun « Axion-IA » seul, sauf AXION IA SAS dans les mentions légales.
- [ ] Logo officiel, non recoloré (§ 2.1).
- [ ] Aucun bleu (teinte de 170° à 260°) hors logos de réseaux tiers.
- [ ] De l'orange brique visible sur chaque écran : bouton, chiffre, soulignement ou mot d'accent.
- [ ] Proportions respectées (§ 4) : couleurs d'appoint 15 % au plus, deux aplats d'appoint au plus.
- [ ] V1 : aucun paragraphe de plus de 40 mots ou de 4 lignes.
- [ ] V3 : jamais plus de 60 mots sans élément visuel.
- [ ] V4 : chaque écran est visuel au moins pour moitié (contrôler les captures à 360 et 1440 px).
- [ ] V5 : les fonds alternent ; jamais deux sections de texte de suite sur le même fond.
- [ ] V6 : un chiffre, une icône ou une pastille par idée.
- [ ] V8 : aucun H2 de plus de 8 mots.
- [ ] V9 : réponse courte d'environ 40 mots sous le H1, non encadrée.
- [ ] V11 : FAQ repliable, dont le JSON-LD reprend le texte au mot près.
- [ ] V12 : deux boutons au plus par écran.
- [ ] Contrastes : 4,5:1 pour le texte, 3:1 pour les grands titres et les icônes. Uniquement des couples du § 3.4.
- [ ] Animations sous `prefers-reduced-motion: no-preference`. L'état final est l'état par défaut.
- [ ] Budgets de performance respectés (`AGENTS.md` du site) et aucun débordement horizontal à 320 px.

---

## 2. Le socle (ne bouge pas)

### 2.1 Logo

- **Fichiers officiels** :
  - site : `public/images/axion-ia-logo-vectoriel-couleur.svg` (pilule blanche, pastille rouge-orangé `#F03000`, texte noir) ;
  - version pour fond sombre : `public/images/axion-ia-logo-vectoriel-blanc-fond-sombre.svg` ;
- **Jamais recoloré, jamais redessiné, jamais déformé.** Le rouge-orangé `#F03000` appartient au logo seul : on ne le reprend jamais comme couleur d'interface.
- Zone de protection : un espace vide d'au moins la hauteur de la pastille autour du logo.
- Taille minimale : 96 px de large à l'écran, 25 mm en impression.
- Fonds autorisés : ivoire, blanc, sable, avec la version couleur ; mocha, encre ou orange brique, avec la version pour fond sombre. Jamais sur une photo chargée ni sur un aplat d'appoint vif.
- Le « A » dessiné du cachet rond, dans les maquettes, est un motif décoratif, pas le logo.

### 2.2 Couleurs du socle

| Nom                               | Code      | Jeton du site                 | Rôle                                                       |
| --------------------------------- | --------- | ----------------------------- | ---------------------------------------------------------- |
| **Ivoire**                        | `#faf8f3` | `--color-bg`                  | fond de page                                               |
| Ivoire chaud                      | `#f7f3ea` | `--color-mocha-fg`            | texte et boutons clairs sur fond sombre                    |
| Blanc papier                      | `#ffffff` | `--color-paper`               | cartes posées sur ivoire ou sable                          |
| **Sable**                         | `#f0e9da` | `--color-sand`                | sections intermédiaires                                    |
| Sable profond                     | `#e6dcc4` | `--color-sand-deep`           | bordures, badges                                           |
| **Mocha**                         | `#2a2520` | `--color-mocha`               | sections fortes. **Ce n'est pas du noir.**                 |
| Mocha doux                        | `#3d362f` | `--color-mocha-soft`          | dégradés sur mocha                                         |
| Encre (noir chaud)                | `#14100e` | `--color-ink`                 | section la plus sombre : carte du hub, pied de page        |
| **Orange brique**                 | `#b23f16` | `--color-terracotta`          | LA couleur de marque                                       |
| Orange brique foncé               | `#8c3010` | `--color-terracotta-deep`     | survol ; liens sur pêche ou lime ; texte sur bouton ivoire |
| Corail (orange brique sur sombre) | `#eb8560` | `--color-terracotta-on-mocha` | orange brique sur mocha ou encre ; mot d'accent du hub     |
| Pêche                             | `#f5e3d8` | `--color-terracotta-soft`     | halo et fond doux brique                                   |
| Texte                             | `#1a1815` | `--color-fg`                  | texte principal. **Ce n'est pas du noir.**                 |
| Texte secondaire                  | `#524b41` | `--color-fg-soft`             | légendes, textes d'appoint                                 |
| Texte tertiaire                   | `#5a4f44` | `--color-fg-muted`            | petites légendes                                           |
| Gris sur mocha                    | `#b5aa9c` | `--color-mocha-fg-muted`      | texte secondaire sur mocha                                 |

**Ancienne valeur** : `#c24a1b`, l'orange brique d'avant le 26/07/2026, retiré parce qu'il donnait 4,42:1 seulement.

- Il n'est plus permis qu'**en bout de dégradé** : dégradé « vedette » `135deg, #8c3010, #b23f16 60%, #c24a1b`.
- Jamais en aplat, jamais en texte.
- Il reste dans le gabarit d'e-mail, le manifeste et des documents anciens : voir le rapport.

---

## 3. La palette d'appoint (le « peps »)

Une page Axion-IA.com joue sur les couleurs. Les couleurs ci-dessous sont **autorisées en plus du socle**, selon les règles du § 4. **Aucun bleu, nulle part.**

### 3.1 Les familles de personnes (pages collaborateur et collaboratrice, validées en v4)

| Couleur                            | Base      | Claire (texte sur sombre) | Pâle (fond de carte) | Fond de page teinté       |
| ---------------------------------- | --------- | ------------------------- | -------------------- | ------------------------- |
| **Prune** (famille « elle »)       | `#8c1d5e` | `#d97bb0`                 | `#f6dcea`            | `#fff3e6` (crème abricot) |
| **Or** (famille « elle ») ★        | `#e5a419` | `#f2c867`                 | `#fbeccb`            | —                         |
| **Vert profond** (famille « lui ») | `#1c5b38` | `#6fbf8c`                 | `#d9ecdf`            | `#f7f9ee` (crème de lin)  |
| **Anis** (famille « lui »)         | `#bcc93c` | `#d6df7a`                 | `#eef2c4`            | —                         |

★ **Le jaune or `#e5a419` est celui de l'étiquette « collaboratrice Axion-IA.com à Lyon ».** Will l'aime : c'est le jaune de référence de la marque. On le pose en **fond**, avec du texte `#1a1815` ou `#14100e` dessus (8,15 et 8,70:1). On l'utilise aussi en texte sur mocha (6,98:1). Jamais en texte sur ivoire (2,05:1).

Sombres de famille, à utiliser seulement dans les dégradés et les halos : nuit prune `#2a0d22`, encre prune `#24131d`, nuit forêt `#0e2217`, encre sous-bois `#15201a`.

### 3.2 Les touches vives et douces (hub, contact, pages neutres)

| Nom                 | Code                                                        | Usage                                                                                                                       |
| ------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Safran**          | `#ffb000`                                                   | autocollants, pastilles, liserés (hub « 12 collaborateurs · 11 villes »). **Décor seulement**, texte encre dessus (10,3:1). |
| **Braise**          | `#ff5a1f`                                                   | touche vive de décor (contact) ; jamais en texte sur clair                                                                  |
| **Rose framboise**  | `#b0174a` · vif `#ff4f7b` · doux `#ffe3ea` · nuit `#4a0f26` | accent rose du hub et de la page de contact                                                                                 |
| **Mandarine** (hub) | `#b34200` · vif `#ff7a1a` · doux `#ffe9d2`                  | accent orangé du hub                                                                                                        |
| Mandarine vive (v4) | `#ff8a4c`                                                   | blocs de chaleur dans la famille « lui » ; texte encre dessus (7,59:1)                                                      |
| Pêche vive          | `#ffcfb0`                                                   | cartes douces, famille « elle »                                                                                             |
| Lime                | `#d4efb4`                                                   | cartes douces, famille « lui »                                                                                              |
| Ocre                | `#b06a12` · foncé `#7d4a0a` · doux `#f6e7cf`                | accent « or brûlé », déjà présent sur le site (`--color-ochre*`)                                                            |
| Jaune clair         | `#ffd27a`                                                   | reflets, étoiles, petits décors sur sombre (hub)                                                                            |

Jetons sourds hérités du site, toujours valides mais **à ne plus choisir pour une page neuve** :

- prune sourde `--color-plum` `#7c4a63` ;
- sauge `--color-sage` `#5e6c54`, gardée par décision de Will du 08/11/2026.

### 3.3 Couleurs de rôle (carte et tuiles du hub)

Elles servent **toujours avec une forme et un libellé** (WCAG 1.4.1), jamais seules.

| Rôle             | Couleur                 | Forme    | Blanc dessus |
| ---------------- | ----------------------- | -------- | ------------ |
| Spécialistes     | prune de rôle `#7a2c96` | carré    | 7,99:1       |
| Développement    | sapin `#14704e`         | triangle | 6,07:1       |
| Mise en relation | ocre de rôle `#9a5a00`  | losange  | 5,47:1       |
| Partenaires      | noir chaud `#2a2520`    | hexagone | 15,2:1       |

Le rôle ne colore **jamais** le fond d'une carte de personne. C'est la famille (elle / lui) qui colore le fond. Le rôle colore la pastille, le point sur la carte et la tuile d'en-tête de groupe.

### 3.4 Contrastes mesurés (WCAG 2.x, rapport de luminance)

Seuils : **4,5:1** pour le texte courant, **3:1** pour le texte de 24 px et plus (ou 19 px en gras) et pour les icônes.

| Couleur                  | sur ivoire `#faf8f3` | sur sable `#f0e9da` | sur mocha `#2a2520` | sur encre `#14100e` | `#1a1815` dessus | blanc dessus |
| ------------------------ | -------------------- | ------------------- | ------------------- | ------------------- | ---------------- | ------------ |
| Orange brique `#b23f16`  | **5,47**             | **4,81**            | 2,61 ✗              | 3,26 ✗              | 3,05             | **5,81**     |
| Brique foncé `#8c3010`   | **7,77**             | **6,83**            | 1,84                | 2,29                | 2,15             | **8,25**     |
| Corail `#eb8560`         | 2,46 ✗               | 2,16                | **5,82**            | **7,26**            | **6,80**         | 2,61         |
| Prune `#8c1d5e`          | **8,07**             | **7,08**            | 1,77                | 2,21                | 2,07             | **8,56**     |
| Prune claire `#d97bb0`   | 2,67                 | 2,34                | **5,35**            | **6,67**            | **6,25**         | 2,83         |
| Or `#e5a419`             | 2,05 ✗               | 1,80                | **6,98**            | **8,70**            | **8,15**         | 2,17         |
| Or clair `#f2c867`       | 1,50                 | 1,31                | **9,56**            | **11,92**           | **11,16**        | 1,59         |
| Vert profond `#1c5b38`   | **7,60**             | **6,67**            | 1,88                | 2,34                | 2,20             | **8,07**     |
| Vert clair `#6fbf8c`     | 2,08                 | 1,83                | **6,87**            | **8,56**            | **8,02**         | 2,21         |
| Anis `#bcc93c`           | 1,71 ✗               | 1,50                | **8,35**            | **10,41**           | **9,75**         | 1,82         |
| Anis clair `#d6df7a`     | 1,35                 | 1,18                | **10,62**           | **13,24**           | **12,40**        | 1,43         |
| Safran `#ffb000`         | 1,73                 | 1,52                | **8,28**            | **10,32**           | **9,67**         | 1,83         |
| Braise `#ff5a1f`         | 2,94                 | 2,58                | **4,87**            | **6,07**            | **5,68**         | 3,12         |
| Framboise `#b0174a`      | **6,45**             | **5,66**            | 2,22                | 2,76                | 2,59             | **6,85**     |
| Framboise vif `#ff4f7b`  | 2,97                 | 2,61                | **4,81**            | **6,00**            | **5,62**         | 3,15         |
| Mandarine hub `#b34200`  | **5,35**             | **4,70**            | 2,67                | 3,33                | 3,12             | **5,68**     |
| Mandarine vive `#ff8a4c` | 2,20                 | 1,93                | **6,50**            | **8,10**            | **7,59**         | 2,34         |
| Ocre `#b06a12`           | 4,02                 | 3,53                | 3,55                | 4,43                | 4,15             | 4,27         |
| Taupe `#7a6a5c`          | **4,89**             | **4,30**            | 2,92                | 3,64                | 3,41             | **5,19**     |
| Ivoire chaud `#f7f3ea`   | —                    | —                   | **13,70**           | **17,08**           | —                | —            |

Couples utiles hors tableau :

- `#1a1815` sur pêche `#f5e3d8` : 14,22 ;
- `#1a1815` sur pêche vive `#ffcfb0` : 12,49 ;
- `#1a1815` sur lime : 14,18 ;
- `#1a1815` sur framboise doux : 14,70 ;
- `#8c3010` sur pêche : 6,62 ; sur pêche vive : 5,82 ; sur lime : 6,60 ; sur or doux : 7,06 ;
- `#b23f16` sur pêche : 4,66 ; sur pêche vive : 4,09 ✗ ;
- prune sur prune pâle : 6,66 ;
- vert sur vert pâle : 6,54 ;
- ivoire chaud sur prune : 7,73 ; sur vert : 7,29 ; sur orange brique : 5,24.

**Lecture en une phrase** :

- Les couleurs **sombres** (brique, brique foncé, prune, vert, framboise, mandarine hub, couleurs de rôle) portent du texte clair et s'écrivent sur ivoire ou sable.
- Les couleurs **claires** (corail, or, anis, safran, braise, mandarine vive, versions claires) portent du texte `#1a1815` et s'écrivent sur mocha ou encre, **jamais en texte sur ivoire ou sable**.
- L'ocre `#b06a12` ne passe 4,5:1 nulle part : on le réserve aux icônes et aux grands titres. Pour du texte, on prend `#7d4a0a`.

---

## 4. Règles d'usage et proportions

- **Proportion par page** :
  - 60 % de fonds du socle (ivoire, sable, mocha, encre) ;
  - 25 % d'orange brique et de texte ;
  - **15 % de couleurs d'appoint au plus**, avec **deux aplats de section d'appoint au plus**.
- **Orange brique visible sur chaque écran** : bouton principal, cachet, chiffres clés, soulignement du prénom, mot d'accent ou lien.
- **Une page de personne porte une seule famille** : « elle » (prune et or) ou « lui » (vert et anis), choisie par `data-palette="elle|lui"` sur `<html>`.
- **Une page neutre** (hub, service, article, contact) ne porte aucune famille, ou en change d'une section à l'autre, jamais deux familles dans le même écran. Elle peut prendre les touches du § 3.2.
- **Ne va JAMAIS aux couleurs d'appoint** :
  - le logo ;
  - le bouton principal (toujours orange brique, texte blanc) ;
  - les liens courants ;
  - le texte courant ;
  - le fond entier d'un héros de page de personne (mocha ou aplat de famille avec halos, comme en v4).
- **Va aux couleurs d'appoint** :
  - halos et dégradés de héros ;
  - étiquette de rôle ;
  - cartes et tuiles ;
  - bandeaux ;
  - pastilles, icônes, illustrations ;
  - avis ;
  - une ou deux sections en aplat ;
  - graphiques.
- **Rythme conseillé d'une page longue** : héros, ivoire, mocha ou encre, ivoire, sable, **aplat d'appoint**, ivoire, mocha, pêche ou lime, **aplat d'appoint**, sable, mocha, ivoire, puis l'appel à l'action en mocha ou en dégradé.
- **Hub** : héros ivoire avec aplat orange brique, puis carte sur encre, personnes sur ivoire, « Qui dirige » sur aplat brique, puis ivoire.
- **Jamais de texte sur une transparence ou un halo** sans mesure du contraste au pire point. Pas de texte de moins de 24 px sur un halo.
- **Aucun bleu** (teinte de 170° à 260°). Les seules exceptions sont les logos officiels de plateformes tierces (Google, LinkedIn) quand on les montre en tant que logos. Le « in » de LinkedIn d'un bouton de partage reste **dans nos couleurs**, comme sur le hub.

---

## 5. Typographie

| Usage                          | Police                 | Réglage (maquettes)                                                                                                                                       |
| ------------------------------ | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tout le texte, tous les titres | **Manrope** (variable) | —                                                                                                                                                         |
| H1                             | Manrope 800            | `clamp(3rem, .6rem + 14.5vw, 6.5rem)` (hub) à `clamp(3.5rem, 2rem + 7vw, 8rem)` (prénom v4) ; interligne .9 à .96 ; `letter-spacing: -.045em` à `-.055em` |
| H2                             | Manrope 800            | `clamp(1.85rem, 1rem + 4vw, 4.5rem)` ; interligne 1 ; `-.035em` ; `max-width: 14ch` à `16ch` ; `text-wrap: balance`                                       |
| H3                             | Manrope 700            | `clamp(1.25rem, 1rem + 1vw, 1.75rem)` ; interligne 1.15 ; `-.02em`                                                                                        |
| Corps                          | Manrope 400            | `clamp(1rem, .94rem + .25vw, 1.1875rem)`, interligne 1.5 (hub) ; 1.0625 à 1.125 rem, interligne 1.6 (v4) ; `text-wrap: pretty`                            |
| Étiquette (pilule)             | Manrope 700            | `clamp(1.375rem, 1rem + 1.4vw, 2.25rem)`, interligne 1.12, `-.02em`, inclinée de −2°                                                                      |
| Boutons                        | Manrope 700            | 1.0625 rem                                                                                                                                                |
| Chiffres clés                  | Manrope 800            | jusqu'à 10 à 12 rem, `-.05em`, interligne .9                                                                                                              |
| Citations, grands guillemets   | **Fraunces italique**  | seulement là                                                                                                                                              |
| Code (site uniquement)         | Inconsolata            | `--font-mono`                                                                                                                                             |

- **Mot d'accent** : sur le hub, il est écrit en **couleur** (`em { font-style: normal; color: #eb8560 }` sur fond sombre, `#b23f16` sur clair), pas en italique. On ne met **plus** d'italique Fraunces dans chaque titre : abandonné au jury v4, et jugé « déjà vu ».
- **Interdits** : Montserrat, Inter, Poppins, Anton, Archivo Black, Bricolage Grotesque, Playfair, Georgia en titre.
  - Les polices manuscrites (Caveat, Kalam) restent permises pour le seul style « tableau » des vidéos, en annotation.
- Pas de capitales espacées ; pas de texte justifié ; graisses utilisées : 400, 600, 700, 800.

> Le site applique aujourd'hui l'échelle « v3.2 » (ADR 0007, H1 plafonné à 80 ou 88 px). Les maquettes montent plus haut (104 à 128 px). Une page refaite peut suivre les maquettes. Ce choix se décide page par page : il n'a aucun coût de performance.

---

## 6. Éléments de style

| Élément                 | Recette (tirée des maquettes)                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Rayons**              | cartes 24 px (`--r`) ; petites cartes 20 px ; tuiles 28 à 32 px ; pilules et boutons 999 px ; disques 50 %                                                                                                                                                                                                                                                                       |
| **Rayons sur le site**  | les gardes CI `radius:check` (aucune valeur arbitraire > 8 px dans `src/app` et `src/components`) et `anti-hex:check` (aucun hex en dur) s'appliquent. On traduit donc par les jetons existants : cartes `rounded-xl` (20 px), tuiles et héros `rounded-2xl` (28 px), pilules `rounded-full`. Couleurs : toujours par jeton (`bg-pep-or`, `text-pep-prune`…), jamais par un hex. |
| **Arche**               | portrait `border-radius: 999px 999px 32px 32px` ; mosaïque d'arches qui se chevauchent (héros du hub)                                                                                                                                                                                                                                                                            |
| **Arc de section**      | jonction en dôme, `border-radius: 50% 50% 0 0 / var(--ed-h) var(--ed-h) 0 0`, avec `--ed-h: clamp(24px, 3.6vw, 48px)`                                                                                                                                                                                                                                                            |
| **Ombres**              | carte : `0 1px 2px rgba(42,37,32,.06), 0 14px 30px -18px rgba(42,37,32,.28)` ; carte haute : `0 18px 40px -16px rgba(42,37,32,.5)` ; sur sombre : `0 26px 40px -22px rgba(30,6,0,.75)` ; teintée de famille : `0 24px 48px -24px color-mix(in srgb, var(--p-nuit) 80%, transparent)`. **Jamais d'ombre noire dure ni de contour noir** (style « autocollant » abandonné).        |
| **Halo**                | `radial-gradient` d'environ 50 × 65 % depuis un coin, couleur à 0,3–0,95 d'opacité, transparente à 72 %. On en empile 3 ou 4 : brique derrière le portrait, appoint en bas à gauche, touche claire en haut.                                                                                                                                                                      |
| **Grain**               | `radial-gradient(rgba(255,255,255,.075) 1px, transparent 1.7px) 0 0/8px 8px` sur sombre ; `rgba(36,19,29,.085)` sur clair                                                                                                                                                                                                                                                        |
| **Dégradé vedette**     | `linear-gradient(135deg, #8c3010, #b23f16 60%, #c24a1b)`                                                                                                                                                                                                                                                                                                                         |
| **Soleil**              | `radial-gradient(circle at 35% 35%, #f5b08f 0%, #eb8560 38%, #b23f16 72%)`                                                                                                                                                                                                                                                                                                       |
| **Dégradés de famille** | elle : `135deg #8c1d5e → #b23f16` ; lui : `160deg #1c5b38 → #0e2217` (texte ivoire chaud)                                                                                                                                                                                                                                                                                        |
| **Autocollant**         | disque safran, texte encre 800, incliné de −11°, avec ombre `0 16px 26px -14px rgba(30,6,0,.8)` et double liseré intérieur ; variante pilule encre, liseré safran 2 px, inclinée de −8°                                                                                                                                                                                          |
| **Étiquette**           | pilule de couleur claire de famille (or, anis), texte encre, inclinée de −2°                                                                                                                                                                                                                                                                                                     |
| **Bandeau**             | bande inclinée (−3° ou +2°) qui défile ; or ou anis et orange brique ; texte encre ou blanc ; copie `aria-hidden` ; pause au survol et au focus                                                                                                                                                                                                                                  |
| **Soulignement feutre** | tracé SVG sous le prénom, trait de 7 px, `#eb8560` sur fond foncé ; animé en `stroke-dashoffset`                                                                                                                                                                                                                                                                                 |
| **Pastille de service** | pilule, picto + libellé, fond pâle et texte foncé                                                                                                                                                                                                                                                                                                                                |
| **Pastille de rôle**    | forme + couleur + libellé (§ 3.3)                                                                                                                                                                                                                                                                                                                                                |
| **Boutons**             | `min-height: 56px` ; `padding: .85rem 1.75rem` ; rayon 999 px ; 700. Principal : fond `#b23f16`, texte blanc. Secondaire : contour 2 px `#1a1815`. Sur aplat brique : fond ivoire chaud, texte `#8c3010`. Cible tactile de 44 px au moins.                                                                                                                                       |
| **Icônes**              | sprite de symboles SVG en ligne, trait 2 px arrondi, couleur `currentColor` ; aucune bibliothèque externe                                                                                                                                                                                                                                                                        |
| **Espacements**         | gouttière 16 px ; écart 12 px ; section `clamp(1.75rem, .75rem + 5.5vw, 6.25rem)` ; marge interne `clamp(1rem, .65rem + 2vw, 2.75rem)` ; grille de 1 colonne (360 px), 6 colonnes (768 px), 12 colonnes (1440 px, max 1280 px)                                                                                                                                                   |
| **Animations**          | `onde` (pulsation des points de carte), `rv` (apparition au défilement, sous `@supports (animation-timeline: view())`), `trace` (soulignement), `pose`, `defile` (bandeau). **Zéro JavaScript.** Tout sous `prefers-reduced-motion: no-preference`, avec une case « Couper les animations » au pied.                                                                             |

---

## 7. Palette des graphiques (6 couleurs, dans l'ordre, sans bleu)

| #   | Sur fond clair          | Sur mocha |
| --- | ----------------------- | --------- |
| 1   | Orange brique `#b23f16` | `#eb8560` |
| 2   | Prune `#8c1d5e`         | `#d97bb0` |
| 3   | Or `#e5a419`            | `#f2c867` |
| 4   | Vert profond `#1c5b38`  | `#6fbf8c` |
| 5   | Anis `#bcc93c`          | `#d6df7a` |
| 6   | Taupe `#7a6a5c`         | `#b5aa9c` |

- Une seule série : orange brique seul.
- Toujours doubler la couleur par une étiquette directe ou un motif (daltonisme).
- Or et anis ne servent jamais à un texte sur fond clair : on étiquette en `#1a1815`.
- Grilles et axes : `#e5ddc8` sur clair, `#4a4239` sur mocha.

---

## 8. Réseaux sociaux

Règles communes :

- Fond ivoire ou mocha, plus **un** aplat d'appoint au plus par visuel.
- Logo officiel non recoloré, dans un coin, avec sa zone de protection.
- Mention « Axion-IA.com » en pied, Manrope 700.
- Titres en Manrope 800, 26 px au moins sur un visuel en 1080 px.
- Aucun bleu, aucun dégradé criard.
- Au plus 25 mots par visuel, hors carrousel.

| Plateforme                | Formats (px)                                                                            | Fond                                                                           | Texte                                                                          | Logo et marque                                                              |
| ------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| **Pinterest** (épingle)   | 1000 × 1500 (2:3)                                                                       | ivoire ; ou aplat or, pêche ou prune pour une série                            | titre `#1a1815` 800 ; mot-clé souligné en orange brique                        | logo en haut ou en bas, centré ; « Axion-IA.com » dans le texte alternatif  |
| **LinkedIn**              | post 1200 × 627 ; carrousel 1080 × 1350 (4:5) ; carré 1080 × 1080                       | couverture mocha avec halo brique ; pages en ivoire et sable, alternées        | ivoire chaud sur mocha ; `#1a1815` sur clair ; chiffres en orange brique ou or | logo en couverture ; « Axion-IA.com » en pied de chaque page                |
| **Instagram**             | feed 1080 × 1350 ; carré 1080 × 1080 ; story et reel 1080 × 1920                        | ivoire, mocha, ou un aplat d'appoint de famille                                | idem                                                                           | logo en couverture ; zone sûre de 250 px en haut et en bas pour les stories |
| **TikTok**                | 1080 × 1920 (9:16)                                                                      | mocha ou encre, avec halos                                                     | sous-titres Manrope 800 ivoire chaud, contour mocha ; mot fort en or ou corail | logo à la fin (carte de fin) ; zone sûre : 150 px à droite, 400 px en bas   |
| **YouTube**               | miniature 1280 × 720 ; Shorts 1080 × 1920 ; bannière 2560 × 1440 (zone sûre 1546 × 423) | aplat orange brique **uni** (pas de dégradé brique vers orange clair) ou mocha | titre ivoire chaud 800, 4 mots au plus ; or ou corail pour le mot fort         | logo en coin ; photo détourée                                               |
| **Avatar de profil**      | 400 × 400 au moins                                                                      | —                                                                              | —                                                                              | `axion-ia-logo-format-cercle-avatar-profil-linkedin-reseaux`                |
| **Image de partage (OG)** | 1200 × 630                                                                              | ivoire ou mocha                                                                | titre 800                                                                      | logo, et « Axion-IA.com » écrit                                             |

Vidéos : mêmes couleurs, même police. Le style « tableau » (fond sable `#f0e9da`, encre `#1a1815`, accent `#b23f16`) remplace la palette ardoise `#110A05` / `#E9DCC8` / `#B44F29`.

---

## 9. E-mails

- Fond ivoire `#faf8f3`, carte blanche, texte `#1a1815`, secondaire `#524b41`.
- Bouton orange brique `#b23f16`, texte blanc ; lien `#b23f16`, et `#8c3010` au survol.
- **Plus de `#c24a1b`, `#cf5527`, `#d1561f`, `#f6f1e8`.**
- Logo en en-tête (PNG, 160 px de large au moins). Signature et pied : « Axion-IA.com », et « AXION IA SAS » dans la mention légale.
- Polices : `Manrope, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`. Fraunces est inutile dans un e-mail.
- Un seul bandeau d'appoint au plus, en pêche ou or doux, avec texte `#1a1815`.

## 10. PDF (guides, devis, conventions, attestations)

- Couverture mocha avec halo brique, logo pour fond sombre, titre ivoire chaud en Manrope 800.
- Pages intérieures ivoire. Encadrés : sable ou pêche, liseré orange brique de 4 px.
- **Aucun encadré bleu** : le bleu doux `#E8F0FA` / `#1F5FA8` du plan « PDF 2027 » est remplacé par le sable et l'orange brique.
- Pied : « Axion-IA.com · AXION IA SAS ».
- Graphiques : palette du § 7.

---

## 11. Jetons CSS prêts

Ces jetons sont ajoutés dans `src/app/globals.css` du site (PR « Charte Axion-IA.com »), **sans être utilisés** pour l'instant. Les jetons déjà présents ne bougent pas.

```css
@theme {
  /* Famille « elle » */
  --color-pep-prune: #8c1d5e; /* fond, ou texte sur clair : 8,07:1 sur ivoire */
  --color-pep-prune-light: #d97bb0; /* texte sur mocha : 5,35:1 */
  --color-pep-prune-soft: #f6dcea;
  --color-pep-or: #e5a419; /* LE jaune or de l'étiquette — fond ; texte #1a1815 dessus (8,15:1) */
  --color-pep-or-light: #f2c867;
  --color-pep-or-soft: #fbeccb;
  --color-pep-creme-abricot: #fff3e6;
  /* Famille « lui » */
  --color-pep-vert: #1c5b38; /* fond, ou texte sur clair : 7,60:1 */
  --color-pep-vert-light: #6fbf8c; /* texte sur mocha : 6,87:1 */
  --color-pep-vert-soft: #d9ecdf;
  --color-pep-anis: #bcc93c; /* fond ; texte #1a1815 dessus (9,75:1) */
  --color-pep-anis-light: #d6df7a;
  --color-pep-anis-soft: #eef2c4;
  --color-pep-creme-lin: #f7f9ee;
  /* Touches vives et douces (hub, contact) */
  --color-pep-safran: #ffb000; /* décor seulement */
  --color-pep-braise: #ff5a1f; /* décor seulement */
  --color-pep-framboise: #b0174a;
  --color-pep-framboise-vif: #ff4f7b;
  --color-pep-framboise-soft: #ffe3ea;
  --color-pep-mandarine: #ff8a4c;
  --color-pep-mandarine-deep: #b34200;
  --color-pep-mandarine-soft: #ffe9d2;
  --color-pep-peche: #ffcfb0;
  --color-pep-lime: #d4efb4;
  --color-pep-jaune-clair: #ffd27a;
  /* Couleurs de rôle (toujours avec forme + libellé) */
  --color-role-specialiste: #7a2c96;
  --color-role-developpement: #14704e;
  --color-role-relation: #9a5a00;
  --color-role-partenaire: #2a2520;
  /* Graphiques */
  --color-chart-1: #b23f16;
  --color-chart-2: #8c1d5e;
  --color-chart-3: #e5a419;
  --color-chart-4: #1c5b38;
  --color-chart-5: #bcc93c;
  --color-chart-6: #7a6a5c;
}
```

Ils complètent les jetons existants du socle : `--color-bg`, `--color-sand`, `--color-mocha`, `--color-ink`, `--color-terracotta`, `--color-terracotta-deep`, `--color-terracotta-on-mocha`, `--color-terracotta-soft`, `--color-fg`, `--color-ochre*`.

- `--color-plum` et `--color-sage` sont des accents **sourds** hérités. `--color-pep-*` sont les teintes vives.
- **`--color-primary` (bleu `#1a4dd9`) est hérité.** Ne jamais l'utiliser dans une page neuve. Son retrait du site est un chantier à part (voir le rapport).

Mise en œuvre d'une page de personne :

```css
:root[data-palette="elle"] {
  --v: var(--color-pep-prune);
  --s: var(--color-pep-or);
  --d: var(--color-pep-peche);
  --f: var(--color-pep-creme-abricot);
}
:root[data-palette="lui"] {
  --v: var(--color-pep-vert);
  --s: var(--color-pep-anis);
  --d: var(--color-pep-lime);
  --f: var(--color-pep-creme-lin);
}
```

---

## 12. Adapter une page existante, pas à pas

1. **Lire la page comme un visiteur pressé.** Faire deux captures, à 360 px et à 1440 px. Compter les écrans où le texte occupe plus de la moitié : ce sont eux qu'on refait.
2. **Nom** : remplacer chaque « Axion-IA », « Axion IA » ou « AxionIA » du texte par « Axion-IA.com ». On ne touche pas les URL ni la raison sociale.
3. **Réponse courte** : écrire, ou ramener, à environ 40 mots sous le H1 (V9).
4. **Couper** : tout paragraphe de plus de 40 mots devient une liste, une carte ou deux phrases (V1). Tout texte qui n'aide pas à décider va dans un bloc repliable ou dans la FAQ (V11).
5. **Une idée, un visuel** : donner à chaque argument un picto, un chiffre ou une pastille (V6). Toute énumération devient une grille de cartes ou une frise (V7).
6. **Titres** : raccourcir chaque H2 à 8 mots au plus (V8).
7. **Fonds** : réattribuer les fonds des sections pour qu'ils alternent (V5). Choisir une ou deux sections en aplat d'appoint (§ 4) et placer le mocha ou l'encre une fois sur trois environ.
8. **Couleurs** : remplacer tout bleu (`--color-primary`, `bg-primary`, `text-primary`) par l'orange brique (actions) ou le mocha (fonds). Remplacer `#c24a1b` par `#b23f16`. Ajouter des touches d'appoint avec les jetons `--color-pep-*`, dans la limite de 15 %.
9. **Héros** : un aplat (brique, mocha, ou famille avec halos), un grand H1 en 800, une étiquette ou un autocollant, deux boutons au plus.
10. **Éléments** : poser les rayons, ombres et arcs du § 6. Retirer les contours noirs et les capitales espacées.
11. **Contrôler** : cocher la grille du § 1.3, mesurer les contrastes avec le tableau du § 3.4, vérifier les budgets de performance.
12. **Livrer** une page à la fois. Garder le texte SEO, repliable. Vérifier que le JSON-LD reprend toujours la FAQ au mot près.

---

## 13. Ce qui ne change pas sans décision de Will

- Le logo, l'orange brique `#b23f16`, l'ivoire `#faf8f3`, le mocha `#2a2520`, la police Manrope.
- La règle d'or « Axion-IA.com ».
- L'absence de bleu.

## 14. Points ouverts, à trancher par Will

1. **Cartes de personnes du hub** : la maquette du hub colore les cartes en framboise (collaboratrice) et en mandarine (collaborateur). Les pages v4 de personne utilisent prune et or (elle), vert et anis (lui). **Proposition de la charte** : à la mise en production, les cartes du hub prennent la famille de la personne (prune ou vert). Framboise et mandarine restent des touches du hub (§ 3.2).
2. **Palette du Studio** : le Studio emploie encore une palette voisine (ivoire `#FAF9F5`, noir `#141413`, orange `#D97757`). Son alignement sur la présente charte est préparé à part ; il sera appliqué après l'accord de Will.
3. **Anciens visuels de publication** (fond `#110A05`, orange `#B44F29`, Montserrat et Inter) : remplacés par le § 8, à confirmer.
4. **Couleur de navigateur** (`theme_color` du manifeste et `themeColor` de `src/app/[locale]/layout.tsx`, aujourd'hui `#c24a1b`) : passer à `#b23f16` (petit changement visuel, chantier à part).
5. **Bleu du site** : `--color-primary` `#1a4dd9` sert encore environ 375 fois, dans 110 composants (boutons, liens, anneaux de focus). Le passage à l'orange brique et au mocha est un chantier de refonte, page par page (§ 12), pas un remplacement global.
6. **Charte PDF Qualiopi v1** : elle est gelée, avec un ivoire `#FAF9F5`, un noir `#141413` et un liseré bleu `#1F5FA8`. Il faut décider si une v2 s'aligne sur la présente charte.

## 15. Documents remplacés

| Document                                                                                                                        | Statut                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `axion-ia/Design.md` (« source de vérité visuelle officielle » : `#c24a1b`, CTA bleu `#1a4dd9`)                                 | **remplacé** : marqué en tête dans la PR                                           |
| `axion-ia/_AUDIT/visual-style-guide.md` (« source de vérité unique » des visuels : `#c24a1b`, bleu)                             | **remplacé** : marqué en tête dans la PR                                           |
| `axion-ia/.claude/skills/axionia-qualiopi` (`SKILL.md`, `reference/03-design-charte.md` : terracotta `#c24a1b`, bleu `#1a4dd9`) | **périmé** sur les couleurs : marqué dans la PR                                    |
| `axion-ia/docs/adr/0002-design-pivot-editorial-v3.md` (bleu primaire, `#c24a1b`)                                                | **remplacé** sur les couleurs : marqué dans la PR                                  |
| `axion-ia/docs/design/gabarits-articles/PLAN.md` (orange brique = marque, bleu jamais couleur de marque)                        | **compatible**, renvoi ajouté                                                      |
| `axion-ia/src/content/press.ts` `BRAND_PALETTE` (publiée aux journalistes : `#C24A1B` et « Bleu éditorial »)                    | **à corriger** (code, changement visible : chantier à part)                        |
| `axion-ia/src/server/qualiopi/documents/charte/v1/couleurs.ts` (charte PDF v1 GELÉE : `#FAF9F5`, `#141413`, bleu `#1F5FA8`)     | **à remplacer par une v2** (chantier à part : la v1 est verrouillée par empreinte) |
| `studio-axion-ia-public/src/briques/charte/axion-2026.ts` et `docs/maquettes/COULEURS-COMMUNES.md`                              | **à aligner** (travail préparé à part)                                             |

Les documents internes remplacés (notes et chartes de travail) sont listés dans le rapport d'audit du dépôt interne.
