# Charte Axion-IA.com : le document unique

**Version 2.0, 05/12/2026.** C'est la seule source de vérité pour tout ce qu'on crée ou modifie : site, e-mails, PDF, documents commerciaux, réseaux sociaux, vidéos, console, Studio, imprimés. Toutes les autres chartes sont vidées et renvoient ici (liste au § 22).

- Copie dans le dépôt du site : `docs/charte/CHARTE-AXION-IA-COM.md`, avec la **page visuelle** `docs/charte/charte-axion-ia-com.html` (chaque recette montrée en vrai) et les aperçus `docs/charte/apercus/`.
- Original : dans le dépôt interne des plans.

La copie du site est **publique**, car le dépôt du site est public. Elle est identique à celle-ci, sauf la liste nominative des documents internes remplacés (§ 22). Une modification se fait dans les deux à la fois (§ 17).

**Référence visuelle** (maquettes du dépôt interne, `pages-collaborateurs/gabarit/`) : la charte se fait à partir de la **nouvelle maquette du hub**, `final/maquette-hub.html`, que Will juge « parfaite ». Elle est complétée par `final/maquette-contact.html` et par les maquettes v4 validées (`v4/maquette-collaboratrice.html`, `v4/maquette-collaborateur-homme.html`), qui fixent les familles d'appoint et le jaune or. **Jamais à partir du code actuel du site.**

Quand ce document se tait, on suit ce que fait la maquette du hub.

---

## 0. Règle d'or : « Axion-IA.com »

On écrit **Axion-IA.com**, jamais « Axion-IA » seul, ni « Axion IA », « AxionIA » ou « axion-ia ».

- Pages, titres, e-mails, PDF, visuels, vidéos, réseaux, console : toujours « Axion-IA.com ».
- Seule exception : la raison sociale légale, **AXION IA SAS**. Elle s'écrit telle quelle dans les mentions légales, CGV, contrats, factures, conventions et documents Qualiopi.
- Dans une adresse (URL, e-mail), on garde le domaine en minuscules : `axion-ia.com`.
- Le trait d'union est un trait normal (`-`). Pour empêcher une coupure en fin de ligne, on enveloppe le nom dans `<span class="nw">` (`white-space: nowrap`). Pas de trait d'union insécable U+2011 : il trompe la recherche et les lecteurs d'écran. (⚠️ La maquette du hub l'emploie encore, et écrit « Axion-IA » seul : à corriger à la mise en production.)
- Voix off : on prononce « Axion I A point com ».
- ⚠️ Le site n'a pas encore basculé : `src/lib/brand.ts` porte `name: "Axion-IA"`. La bascule est un **chantier à part**, avec contrôle SEO. En attendant, toute page neuve ou refaite écrit « Axion-IA.com » dans son texte.

---

## 1. Principe n° 1 : pages visuelles d'abord

> « Toutes nos pages vont être très visuelles, pas trop textuelles, jouer sur les couleurs pour vraiment être visuel. » (Will, 05/12/2026)

Une page Axion-IA.com se **regarde** avant de se lire. Le texte utile au référencement reste présent, mais il ne prend jamais le dessus. Les chiffres ci-dessous sont **mesurés** sur les maquettes de référence ; ils servent de plafond.

### 1.1 Règles mesurables

| #   | Règle                                                                                                                                                                                                            | Mesure dans les maquettes                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| V1  | **Paragraphe : 40 mots au plus**, 4 lignes au plus à l'écran large. Largeur de 46 à 62 caractères (`max-width: 46ch` à `62ch`).                                                                                  | Plus long paragraphe : hub 42 mots, v4 41, contact 34      |
| V2  | **Paragraphe typique : 15 mots au plus.** La moitié des paragraphes d'une page en font moins de 15.                                                                                                              | Médiane : hub 7 mots, contact 8,5, v4 13                   |
| V3  | **60 mots au plus avant un élément visuel** (carte, chiffre clé, icône, photo, bandeau, schéma).                                                                                                                 | Aucun bloc de plus de 42 mots sans visuel                  |
| V4  | **La moitié au moins de chaque écran est visuelle** (360 × 740 et 1440 × 900) : aplats, cartes, chiffres, icônes, illustrations, photos, bandeaux, schémas.                                                      | Héros du hub : aplat brique + arches + cachet              |
| V5  | **Les fonds alternent.** Deux sections de texte qui se suivent n'ont jamais le même fond. Des sections de cartes colorées peuvent se suivre sur ivoire. Jamais plus de trois sections de suite sur le même fond. | v4 : 15 sections, jamais deux fonds identiques à la suite  |
| V6  | **Une idée = un chiffre clé, une icône ou une pastille.**                                                                                                                                                        | Hub : pastilles de services, « 12 · 11 villes »            |
| V7  | **Listes et cartes plutôt que paragraphes.** Une énumération de 3 éléments ou plus devient une liste, une grille de cartes ou une frise.                                                                         | Hub : grille de personnes, 3 étapes « Rejoindre »          |
| V8  | **Titres courts.** H2 : 6 mots en moyenne, **8 mots au plus**. H1 : une ligne d'accroche.                                                                                                                        | H2 du hub : 2 à 5 mots                                     |
| V9  | **Réponse courte en tête** (pour Google et les IA) : sous le H1, environ **40 mots**, texte normal (`.reponse`), 52 caractères de large au plus, ni encadrée ni sur un aplat, 6 lignes au plus sur téléphone.    | `.reponse` du hub : `max-width: 52ch`                      |
| V10 | **Volume de texte visible**, hors contenu replié : environ 1 200 mots pour un hub ou un service, 1 700 pour une page de personne, 350 pour un contact.                                                           | Hub 1 176 · v4 1 669 · contact 330                         |
| V11 | **Le contenu SEO reste présent, mais replié** : FAQ en `<details name="faq">` (JSON-LD au mot près), blocs « En savoir plus ».                                                                                   | Hub : 5 `<details>`                                        |
| V12 | **Deux boutons au plus par écran** : le principal en orange brique, le secondaire en contour.                                                                                                                    | Hub : « Trouver un collaborateur » + « Réserver un appel » |

### 1.2 À faire / à éviter

| À faire (exemple pris dans les maquettes)                                                                            | À éviter                                       |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Héros avec aplat orange brique débordant, mosaïque d'arches et cachet safran « 12 collaborateurs · 11 villes » (hub) | Héros blanc avec un titre et trois paragraphes |
| Promesse en une ligne, puis 4 pastilles de services (hub)                                                            | Un paragraphe de présentation de 120 mots      |
| Chiffres géants (10 rem, graisse 800) sur une tuile (v4)                                                             | Des chiffres noyés dans une phrase             |
| Frise numérotée avec galets ou disques (hub, contact)                                                                | « Après X, elle a rejoint Y, puis… »           |
| Carte « Rejoindre » safran inclinée de −2° (hub)                                                                     | Un bloc d'appel gris et droit                  |
| Bandeau incliné double (contact)                                                                                     | Un séparateur fin                              |
| FAQ repliable : 4 questions, « + » brique qui tourne (hub)                                                           | FAQ dépliée de 15 questions                    |
| Carte de France plein bord sur encre, trame de points (hub)                                                          | Liste de villes en texte seul                  |
| Un mot du titre en italique serif de couleur, souligné à la main (hub)                                               | Titre tout en gras, sans accent                |

### 1.3 Grille de contrôle d'une page neuve ou refaite

- [ ] « Axion-IA.com » partout ; AXION IA SAS seulement dans les mentions légales.
- [ ] Logo officiel, non recoloré, à sa taille (§ 3).
- [ ] Aucun bleu (teinte de 170° à 260°) hors logos de réseaux tiers.
- [ ] De l'orange brique visible sur chaque écran.
- [ ] Couleurs d'appoint 15 % au plus, deux aplats d'appoint au plus (§ 6).
- [ ] V1 à V12 respectées (contrôler les captures à 360 et 1440 px).
- [ ] Un mot en italique serif de couleur par titre au plus (§ 7) ; détails modernes dans leurs maximums (§ 8.23).
- [ ] Voix : vouvoiement, aucun mot interdit (§ 2).
- [ ] Contrastes du § 5.4 seulement : 4,5:1 texte, 3:1 grands titres et icônes (§ 14).
- [ ] Animations sous `prefers-reduced-motion: no-preference` ; l'état final est l'état par défaut ; zéro JavaScript décoratif.
- [ ] Budgets de performance (`AGENTS.md` du site) ; aucun débordement horizontal à 320 px.

### 1.4 L'exemple : le hub, écran par écran

| Écran du hub                      | Ce qui le rend visuel                                                                                                                                                                  | Règles                               |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Héros (ivoire)                    | H1 géant avec « équipe » en italique serif brique souligné à la main ; aplat brique débordant à droite ; mosaïque d'arches, formes flottantes, cachet safran ; 4 pastilles de services | V4, V6, V9, V12, D1, D3, D6, D8, D10 |
| Carte (encre)                     | Carte de France à trame de points, halos braise et framboise, filtres en pilules, légende chiffrée en safran                                                                           | V4, V7, D14, D20                     |
| Personnes (ivoire)                | Grille de cartes à arches, tuiles de rôle en dégradé                                                                                                                                   | V7, D5, D21                          |
| Qui dirige (aplat brique)         | Portrait en arche sur soleil, pilule « Fondateur » inclinée                                                                                                                            | V5, D5, D12, D13                     |
| Ce que fait Axion-IA.com (ivoire) | Grande tuile vedette + 3 tuiles à pictogramme                                                                                                                                          | V6, V7, § 11                         |
| Méthode (mocha)                   | « Chiffrer, Essayer, Trancher. » en trois couleurs                                                                                                                                     | D4                                   |
| Rejoindre (ivoire)                | Carte safran inclinée, cachet framboise, 3 disques numérotés                                                                                                                           | D10, D16, D18                        |
| FAQ (ivoire)                      | 4 questions repliables, « + » qui tourne                                                                                                                                               | V11, D22                             |

---

## 2. Voix et ton

| Règle                                                                   | Détail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vouvoiement, partout**                                                | Site, e-mails, réseaux, vidéos, documents, console côté clients et collaborateurs. Le tutoiement est refusé par le contrôle `detecterTutoiement` (`src/server/content-gen/quality/vouvoiement.ts`). Sur une page de personne, la personne parle en « je » et vouvoie le lecteur.                                                                                                                                                                                                                                                                                                                                             |
| **Phrases courtes**                                                     | Une idée par phrase. Visé : 15 mots en moyenne, 25 au plus. Verbes actifs, mots de tous les jours, aucun jargon non expliqué.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Qui nous sommes**                                                     | « Axion-IA.com, **start-up française** » (SAS). Ses partenaires de terrain sont des **« collaborateurs Axion-IA.com »** et des **« collaboratrices Axion-IA.com »**. Côté clients, JAMAIS « indépendant(e) », « freelance » ni « apporteur d'affaires » (ça baisse la crédibilité) ; le statut est dit une seule fois par page, discrètement, en petit en bas : « Les collaborateurs d'Axion-IA.com exercent sous leur propre statut professionnel. » Ces mots restent permis dans les textes réglementaires (contrat, accord, avenant, mentions légales), la page de recrutement et les textes adressés aux collaborateurs. |
| **Mots interdits**                                                      | « générée par IA » (jamais, ni sur un texte ni sur une image) · « Aucun gain garanti » · « freelance » · côté clients : « indépendant(e) », « apporteur d'affaires » · « Grenoble » dans les textes communs (permis dans les mentions légales, sur les pages de Grenoble et sur la page d'un collaborateur de Grenoble) · « sans discussion » · « 5 fois ».                                                                                                                                                                                                                                                                  |
| **Formules de pression interdites** (challenges, supports d'apporteurs) | « il vous reste », « plus que N », « dernière chance », « ne manquez pas », « dépêchez-vous », compteurs « N sur M », « votre objectif », « vous devez », « obligatoire », classements publiés, point d'exclamation. Liste exacte et à jour : `src/features/apporteurs-reseau/challenge-textes-interdits.ts`.                                                                                                                                                                                                                                                                                                                |
| **Promesses**                                                           | Toute promesse chiffrée est celle du catalogue, jamais plus. Aucune certification revendiquée avant sa délivrance.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Ton**                                                                 | Direct, concret, chaleureux. Des résultats, pas des concepts. On montre une preuve (chiffre, exemple) plutôt qu'un adjectif.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

---

## 3. Logo

- **Le logo officiel contient déjà « .com »** : pilule blanche, pastille rouge-orangé `#F03000`, texte noir. Il ne se redessine jamais.
- **Fichiers** (dépôt du site, `public/images/`) :
  - couleur, vectoriel : `axion-ia-logo-vectoriel-couleur.svg` (référence des maquettes) ;
  - pour fond sombre : `axion-ia-logo-vectoriel-blanc-fond-sombre.svg`, `axion-ia-logo-blanc-fond-transparent-haute-resolution-site-web.*` ;
  - e-mail : `axion-ia-logo-blanc-transparent-500px-email-web-compact.*` ;
  - horizontaux : `axion-ia-logo-horizontal-fond-blanc.*`, `axion-ia-logo-horizontal-transparent.*` ;
  - avatar rond des réseaux : `axion-ia-logo-format-cercle-avatar-profil-linkedin-reseaux.*` ;
  - icône carrée des réseaux : `axion-ia-logo-icone-carre-sans-fond-500px-reseaux-sociaux.*` ;
  - icônes d'appli : `axion-ia-icone-app-fond-creme.*`, `axion-ia-icone-app-transparent.*` ;
  - favicon et icônes du navigateur : `src/app/favicon.ico`, `src/app/icon.png`, `src/app/apple-icon.png`.
- **Versions** : la version couleur sert sur ivoire, blanc, sable, **et sur mocha ou encre** (sa pilule blanche la protège : pied de page du hub). La version blanche sert sur orange brique, sur photo sombre et en vidéo.
- **Taille** : en-tête du site 44 px de haut (hub) ; 96 px de large au moins à l'écran ; 25 mm de large au moins à l'impression ; 160 px de large au moins dans un e-mail.
- **Zone de protection** : un vide égal à la hauteur de la pastille tout autour.
- **Interdits** : déformer, recolorer, ajouter une ombre, un contour ou un effet, pivoter, poser sur une photo chargée ou sur un aplat d'appoint vif (safran, braise, framboise), découper la pastille, reprendre le `#F03000` comme couleur d'interface.
- Le « A » dessiné de certains visuels du Studio est un motif, pas le logo.
- **Couleur du navigateur** (`theme-color`) : encre `#14100e` sur le hub ; le site porte encore `#c24a1b` (point n° 4 du § 21).

---

## 4. Couleurs du socle (ne bougent pas)

| Nom                 | Code      | Jeton du site                 | Rôle                                              |
| ------------------- | --------- | ----------------------------- | ------------------------------------------------- |
| **Ivoire**          | `#faf8f3` | `--color-bg`                  | fond de page                                      |
| Ivoire chaud        | `#f7f3ea` | `--color-mocha-fg`            | texte et boutons clairs sur fond sombre ; liserés |
| Blanc papier        | `#ffffff` | `--color-paper`               | cartes posées sur ivoire ou sable                 |
| **Sable**           | `#f0e9da` | `--color-sand`                | sections intermédiaires                           |
| Sable profond       | `#e6dcc4` | `--color-sand-deep`           | bordures, badges                                  |
| Pêche               | `#f5e3d8` | `--color-terracotta-soft`     | pastilles, FAQ ouverte, fond doux brique          |
| **Mocha**           | `#2a2520` | `--color-mocha`               | sections fortes. **Ce n'est pas du noir.**        |
| Mocha doux          | `#3d362f` | `--color-mocha-soft`          | dégradés sur mocha                                |
| **Encre**           | `#14100e` | `--color-ink`                 | section la plus sombre (carte du hub)             |
| **Orange brique**   | `#b23f16` | `--color-terracotta`          | LA couleur de marque                              |
| Orange brique foncé | `#8c3010` | `--color-terracotta-deep`     | survol ; texte sur bouton ivoire                  |
| Corail              | `#eb8560` | `--color-terracotta-on-mocha` | orange brique sur fond sombre                     |
| Texte               | `#1a1815` | `--color-fg`                  | texte principal                                   |
| Texte secondaire    | `#524b41` | `--color-fg-soft`             | légendes                                          |
| Texte tertiaire     | `#5a4f44` | `--color-fg-muted`            | petites légendes                                  |
| Gris sur mocha      | `#b5aa9c` | `--color-mocha-fg-muted`      | texte secondaire sur mocha (14 px et plus)        |

**Ancien orange** `#c24a1b` (avant le 26/07/2026, 4,42:1 seulement) : permis **seulement en bout de dégradé** (« vedette » `135deg, #8c3010, #b23f16 60%, #c24a1b`, et fond d'arche). Jamais en aplat, jamais en texte.

---

## 5. La palette d'appoint (le « peps »)

Autorisée **en plus du socle**, selon les règles du § 6. **Aucun bleu, nulle part.**

### 5.1 Les familles de personnes (pages collaborateur et collaboratrice, v4)

| Couleur                    | Base      | Claire (sur sombre) | Pâle (fond de carte) | Fond de page teinté       |
| -------------------------- | --------- | ------------------- | -------------------- | ------------------------- |
| **Prune** (« elle »)       | `#8c1d5e` | `#d97bb0`           | `#f6dcea`            | `#fff3e6` (crème abricot) |
| **Or** (« elle ») ★        | `#e5a419` | `#f2c867`           | `#fbeccb`            | —                         |
| **Vert profond** (« lui ») | `#1c5b38` | `#6fbf8c`           | `#d9ecdf`            | `#f7f9ee` (crème de lin)  |
| **Anis** (« lui »)         | `#bcc93c` | `#d6df7a`           | `#eef2c4`            | —                         |

★ **Le jaune or `#e5a419` est celui de l'étiquette « collaboratrice Axion-IA.com à Lyon »** : le jaune de référence de la marque. En **fond**, avec du texte `#1a1815` ou `#14100e` (8,15 et 8,70:1) ; en texte sur mocha (6,98:1). Jamais en texte sur ivoire (2,05:1).

Sombres de famille, pour dégradés et halos seulement : nuit prune `#2a0d22`, encre prune `#24131d`, nuit forêt `#0e2217`, encre sous-bois `#15201a`.

### 5.2 Les touches vives et douces (hub, contact, pages neutres)

| Nom                 | Code                                                        | Usage                                                                                               |
| ------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Safran**          | `#ffb000`                                                   | cachets, pastilles, carte « Rejoindre », chiffres et titres sur encre. Texte encre dessus (10,3:1). |
| **Braise**          | `#ff5a1f`                                                   | souligné à la main, soleil, flèche ronde. **Décor seulement**, jamais en texte sur clair.           |
| **Framboise**       | `#b0174a` · vif `#ff4f7b` · doux `#ffe3ea` · nuit `#4a0f26` | accent rose du hub et du contact                                                                    |
| **Mandarine**       | `#b34200` · vif `#ff7a1a` · doux `#ffe9d2`                  | accent orangé du hub                                                                                |
| Mandarine vive (v4) | `#ff8a4c`                                                   | blocs de chaleur, famille « lui » ; texte encre dessus (7,59:1)                                     |
| Pêche vive          | `#ffcfb0`                                                   | cartes douces, famille « elle »                                                                     |
| Lime                | `#d4efb4`                                                   | cartes douces, famille « lui »                                                                      |
| Ocre                | `#b06a12` · foncé `#7d4a0a` · doux `#f6e7cf`                | « or brûlé », jetons `--color-ochre*`                                                               |
| Jaune clair         | `#ffd27a`                                                   | cœur du soleil, mot d'accent sur aplat brique (titre de 24 px et plus)                              |

Jetons sourds hérités, valides mais **à ne plus choisir pour une page neuve** : prune sourde `--color-plum` `#7c4a63` ; sauge `--color-sage` `#5e6c54` (gardée par décision de Will du 08/11/2026).

### 5.3 Couleurs de rôle (carte et tuiles du hub)

Toujours **avec une forme et un libellé** (WCAG 1.4.1), jamais seules.

| Rôle             | Couleur                 | Forme    | Blanc dessus |
| ---------------- | ----------------------- | -------- | ------------ |
| Spécialistes     | prune de rôle `#7a2c96` | carré    | 7,99:1       |
| Développement    | sapin `#14704e`         | triangle | 6,07:1       |
| Mise en relation | ocre de rôle `#9a5a00`  | losange  | 5,47:1       |
| Partenaires      | noir chaud `#2a2520`    | hexagone | 15,2:1       |

Le rôle ne colore **jamais** le fond d'une carte de personne : il colore la pastille, le point sur la carte et la tuile de groupe.

### 5.4 Contrastes mesurés (WCAG 2.x)

Seuils : **4,5:1** texte courant ; **3:1** texte de 24 px et plus (19 px en gras) et icônes.

| Couleur                  | sur ivoire | sur sable | sur mocha | sur encre | `#1a1815` dessus | blanc dessus |
| ------------------------ | ---------- | --------- | --------- | --------- | ---------------- | ------------ |
| Orange brique `#b23f16`  | **5,47**   | **4,81**  | 2,61 ✗    | 3,26 ✗    | 3,05             | **5,81**     |
| Brique foncé `#8c3010`   | **7,77**   | **6,83**  | 1,84      | 2,29      | 2,15             | **8,25**     |
| Corail `#eb8560`         | 2,46 ✗     | 2,16      | **5,82**  | **7,26**  | **6,80**         | 2,61         |
| Prune `#8c1d5e`          | **8,07**   | **7,08**  | 1,77      | 2,21      | 2,07             | **8,56**     |
| Prune claire `#d97bb0`   | 2,67       | 2,34      | **5,35**  | **6,67**  | **6,25**         | 2,83         |
| Or `#e5a419`             | 2,05 ✗     | 1,80      | **6,98**  | **8,70**  | **8,15**         | 2,17         |
| Or clair `#f2c867`       | 1,50       | 1,31      | **9,56**  | **11,92** | **11,16**        | 1,59         |
| Vert profond `#1c5b38`   | **7,60**   | **6,67**  | 1,88      | 2,34      | 2,20             | **8,07**     |
| Vert clair `#6fbf8c`     | 2,08       | 1,83      | **6,87**  | **8,56**  | **8,02**         | 2,21         |
| Anis `#bcc93c`           | 1,71 ✗     | 1,50      | **8,35**  | **10,41** | **9,75**         | 1,82         |
| Safran `#ffb000`         | 1,73       | 1,52      | **8,28**  | **10,32** | **9,67**         | 1,83         |
| Braise `#ff5a1f`         | 2,94       | 2,58      | **4,87**  | **6,07**  | **5,68**         | 3,12         |
| Framboise `#b0174a`      | **6,45**   | **5,66**  | 2,22      | 2,76      | 2,59             | **6,85**     |
| Framboise vif `#ff4f7b`  | 2,97       | 2,61      | **4,81**  | **6,00**  | **5,62**         | 3,15         |
| Mandarine `#b34200`      | **5,35**   | **4,70**  | 2,67      | 3,33      | 3,12             | **5,68**     |
| Mandarine vive `#ff8a4c` | 2,20       | 1,93      | **6,50**  | **8,10**  | **7,59**         | 2,34         |
| Ocre `#b06a12`           | 4,02       | 3,53      | 3,55      | 4,43      | 4,15             | 4,27         |
| Taupe `#7a6a5c`          | **4,89**   | **4,30**  | 2,92      | 3,64      | 3,41             | **5,19**     |

Couples utiles hors tableau :

- `#1a1815` sur pêche 14,22 ; sur pêche vive 12,49 ; sur lime 14,18 ; sur framboise doux 14,70 ; sur mandarine douce 15,05 ;
- `#8c3010` sur pêche 6,62 ; sur pêche vive 5,82 ; sur lime 6,60 ; sur or doux 7,06 ; **sur safran 4,50** (titres seulement) ;
- `#b23f16` sur pêche 4,66 ; sur pêche vive 4,09 ✗ ;
- `#b0174a` sur framboise doux 5,68 ; `#0d5538` sur mandarine douce 7,52 ;
- jaune clair `#ffd27a` sur orange brique **4,08** (24 px et plus seulement) ; `#ffe3c9` sur orange brique 4,72 ;
- blanc sur `#e2491a` 4,04 et sur `#c24a1b` 4,90 : le texte se pose sur la partie foncée d'un dégradé vedette, jamais sur son bout clair ;
- ivoire chaud sur prune 7,73 ; sur vert 7,29 ; sur orange brique 5,24 ; `#e6dfd2` sur encre 14,28.

**En une phrase** : les couleurs **sombres** portent du texte clair et s'écrivent sur ivoire ou sable ; les couleurs **claires** (corail, or, anis, safran, braise, versions claires) portent du texte `#1a1815` et s'écrivent sur mocha ou encre, **jamais en texte sur ivoire**. L'ocre `#b06a12` ne passe 4,5:1 nulle part : icônes et grands titres seulement ; en texte, `#7d4a0a`.

---

## 6. Règles d'usage et proportions

- **Proportion par page** : 60 % de fonds du socle ; 25 % d'orange brique et de texte ; **15 % de couleurs d'appoint au plus**, avec **deux aplats de section d'appoint au plus**.
- **Orange brique visible sur chaque écran** : bouton, chiffre, souligné, mot d'accent ou lien.
- **Une page de personne porte une seule famille** (`data-palette="elle|lui"` sur `<html>`).
- **Une page neutre** (hub, service, article, contact) ne porte aucune famille, ou jamais deux dans le même écran. Elle prend les touches du § 5.2.
- **Ne vont JAMAIS aux couleurs d'appoint** : le logo ; le bouton principal (orange brique, texte blanc ; ivoire à texte brique foncé sur un aplat brique ; encre sur safran) ; les liens courants ; le texte courant ; le fond entier d'un héros de page de personne.
- **Vont aux couleurs d'appoint** : halos, soleils, cachets, étiquettes, cartes et tuiles, bandeaux, pastilles, icônes, illustrations, avis, une ou deux sections en aplat, graphiques.
- **Rythme d'une page longue** : héros, ivoire, mocha ou encre, ivoire, sable, aplat d'appoint, ivoire, mocha, pêche, aplat d'appoint, sable, mocha, ivoire, appel final en mocha ou dégradé vedette. **Hub** : héros ivoire + aplat brique, carte sur encre, personnes sur ivoire, « Qui dirige » sur aplat brique, tuiles sur ivoire, méthode sur mocha, « Rejoindre » sur ivoire, pied mocha.
- **Jamais de texte sur une transparence ou un halo** sans mesure au pire point ; pas de texte de moins de 24 px sur un halo.
- **Aucun bleu** (teinte de 170° à 260°). Seules exceptions : les logos officiels de plateformes tierces montrés comme logos. Le « in » d'un bouton de partage reste **dans nos couleurs**.

---

## 7. Typographie

| Usage                          | Police                         | Réglage (maquette du hub)                                                                                            |
| ------------------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Tout le texte, tous les titres | **Manrope** (variable 200-800) | —                                                                                                                    |
| H1                             | Manrope 800                    | `clamp(3rem, .6rem + 14.5vw, 6.5rem)`, `min(8.4vw, 7.25rem)` dès 900 px ; interligne .96 ; `letter-spacing: -.055em` |
| H2                             | Manrope 800                    | `clamp(1.85rem, 1rem + 4vw, 4.5rem)` ; interligne 1 ; `-.035em` ; `max-width: 14ch` à `16ch` ; `text-wrap: balance`  |
| H3                             | Manrope 700                    | `clamp(1.25rem, 1rem + 1vw, 1.75rem)` ; interligne 1.15 ; `-.02em`                                                   |
| Sous-titre du héros            | Manrope 700                    | `clamp(1.2rem, 1rem + 1vw, 1.7rem)` ; interligne 1.2 ; `max-width: 30ch`                                             |
| Corps                          | Manrope 400                    | `clamp(1rem, .94rem + .25vw, 1.1875rem)` ; interligne 1.5 ; `text-wrap: pretty`                                      |
| Boutons                        | Manrope 700 (800 au contact)   | 1.0625 rem                                                                                                           |
| Chiffres clés                  | Manrope 800                    | jusqu'à 10 à 12 rem, `-.05em`, interligne .9                                                                         |
| **Mot d'accent**               | **Fraunces italique** 400      | `font-variation-settings: "opsz" 144, "SOFT" 100` ; couleur d'accent (§ 8, D3)                                       |
| Citations, grands guillemets   | Fraunces italique              | —                                                                                                                    |
| Code (site seulement)          | Inconsolata                    | `--font-mono`                                                                                                        |

- **Mot d'accent (correction de la v1.0)** : la maquette du hub met **un mot de chaque H1 et H2 en Fraunces italique de couleur** (« L'_équipe_ », « Vos _questions_ »). C'est la référence : la v1.0, tirée des pages v4, disait l'inverse. Un mot par titre au plus, jamais dans le corps ni dans un bouton. Le mot en couleur sans italique (`em`, corail sur sombre) reste permis dans le texte courant.
- **Interdits** : Montserrat, Inter, Poppins, Anton, Archivo Black, Bricolage Grotesque, Playfair, Georgia en titre. Polices manuscrites (Caveat, Kalam) : seulement en annotation des vidéos « tableau ».
- Pas de capitales espacées (sauf le tampon de lieu, D11) ; pas de texte justifié ; graisses 400, 500 (Fraunces), 600, 700, 800.
- Le site applique aujourd'hui l'échelle « v3.2 » (ADR 0007, H1 plafonné à 80 ou 88 px). Une page refaite suit la maquette ; ce choix n'a aucun coût de performance.

---

## 8. Les détails qui font la modernité

Inventaire **un par un** des détails de la maquette du hub (et du contact). Chacun : aperçu, code à copier, usage, maximum. La page `docs/charte/charte-axion-ia-com.html` du site les montre tous en vrai. Couleurs écrites en hex pour pouvoir copier ; sur le site, **toujours par jeton** (§ 15, garde `anti-hex`).

### D1. Souligné à la main

![Souligné à la main](apercus/d01.webp)

- **Usage** : sous UN mot du H1 ou d'un H2, en général le mot en italique serif. Trait braise, tracé ondulé.
- **Maximum** : 1 par écran, 2 par page.

```css
.sou {
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 14' preserveAspectRatio='none'%3E%3Cpath d='M3 9C25 2 40 13 62 7S100 3 120 8s48 5 77-3' fill='none' stroke='%23ff5a1f' stroke-width='5' stroke-linecap='round'/%3E%3C/svg%3E")
    no-repeat 0 100%/100% 0.16em;
  padding-bottom: 0.12em;
}
```

### D2. Trait de feutre sous un titre

![Trait de feutre](apercus/d02.webp)

- **Usage** : sous le prénom ou le dernier mot d'un très grand titre (contact, page de personne). Tracé SVG séparé, trait de 7, braise sur clair, corail sur sombre. Peut se dessiner à l'arrivée (`stroke-dashoffset`).
- **Maximum** : 1 par page ; jamais avec D1 dans le même écran.

```html
<svg class="souligne" viewBox="0 0 360 28" aria-hidden="true" focusable="false">
  <path
    d="M6 18C70 6 140 4 200 10s110 8 154-2"
    fill="none"
    stroke="currentColor"
    stroke-width="7"
    stroke-linecap="round"
  />
</svg>
<style>
  .souligne {
    display: block;
    width: min(100%, 360px);
    height: auto;
    margin-top: 0.35rem;
    color: #ff5a1f;
  }
</style>
```

### D3. Italique serif de couleur

![Italique serif de couleur](apercus/d03.webp)

- **Usage** : UN mot par titre. Couleurs : brique (ou framboise) sur clair ; corail, safran ou or clair sur sombre ; jaune clair `#ffd27a` sur aplat brique ; brique foncé sur safran ; blanc sur dégradé vedette.
- **Maximum** : 1 mot par titre.

```css
.accent {
  font-family: "Fraunces", Georgia, serif;
  font-style: italic;
  font-weight: 400;
  font-variation-settings:
    "opsz" 144,
    "SOFT" 100;
  letter-spacing: -0.01em;
  color: #b23f16;
}
h1 .accent {
  font-size: 1.02em;
  letter-spacing: -0.03em;
}
.sombre .accent {
  color: #eb8560;
}
```

### D4. Mots en couleurs successives

![Mots en couleurs successives](apercus/d04.webp)

- **Usage** : devise ou méthode en trois mots, sur une bande mocha pleine largeur : ivoire, safran, corail, avec `aria-label` sur le paragraphe.
- **Maximum** : 1 par page.

```css
.meth {
  background: #2a2520;
  font-weight: 800;
  letter-spacing: -0.055em;
  line-height: 0.95;
  font-size: clamp(2.9rem, 1rem + 10vw, 9rem);
}
.meth .m1 {
  color: #f7f3ea;
}
.meth .m2 {
  color: #ffb000;
}
.meth .m3 {
  color: #eb8560;
}
```

### D5. Arches

![Arches](apercus/d05.webp)

- **Usage** : cadre de tout portrait, photo ou silhouette. Dôme en haut, coins de 28 px en bas, liseré ivoire de 4 à 6 px, dégradé pastel vers vif (framboise, mandarine, safran, brique).
- **Maximum** : sans limite pour les portraits ; c'est LA forme des personnes.

```css
.ar {
  overflow: hidden;
  border-radius: 999px 999px 28px 28px;
  aspect-ratio: 4/5;
  border: 5px solid #f7f3ea;
  box-shadow: 0 26px 40px -22px rgba(30, 6, 0, 0.75);
}
.ar-f {
  background: linear-gradient(170deg, #ffd3de, #ff4f7b);
}
.ar-m {
  background: linear-gradient(170deg, #ffe2c2, #ff7a1a);
}
.ar-s {
  background: linear-gradient(170deg, #fff0bd, #ffb000);
}
.ar-t {
  background: linear-gradient(170deg, #f9c4a8, #c24a1b);
}
```

### D6. Mosaïque d'arches sur aplat débordant

![Mosaïque d'arches](apercus/d06.webp)

- **Usage** : visuel de héros. 3 arches inclinées (−3°, +4°, −2°) et un disque se chevauchent sur un soleil (D13), entourés de formes flottantes (D8) et d'un cachet (D10). Dès 900 px, l'aplat brique sort de la grille jusqu'au bord droit de l'écran, coin bas gauche arrondi de 56 px. Sous 900 px, l'aplat devient une carte de 32 px de rayon.
- **Maximum** : 1 par page, au héros. La composition compte pour UN détail.

```css
.mosa {
  position: relative;
  aspect-ratio: 1;
}
.mosa > * {
  position: absolute;
}
.a1 {
  left: 3%;
  top: 20%;
  width: 45%;
  height: 64%;
  rotate: -3deg;
}
.a2 {
  left: 42%;
  top: 2%;
  width: 34%;
  height: 46%;
  rotate: 4deg;
}
.a3 {
  left: 63%;
  top: 34%;
  width: 34%;
  height: 46%;
  rotate: -2deg;
}
.a4 {
  left: 21%;
  top: 68%;
  width: 27%;
  height: 27%;
  border-radius: 50%;
}
@media (min-width: 900px) {
  .hvis::before {
    content: "";
    position: absolute;
    z-index: -1;
    top: -400px;
    bottom: calc(-1 * var(--hb));
    left: 14%;
    right: calc(-1 * var(--ext));
    background: linear-gradient(160deg, #8c3010, #b23f16 55%, #c24a1b);
    border-bottom-left-radius: 56px;
  }
}
/* --ext:max(var(--gut),calc((100vw - 1320px)/2 + var(--gut))) */
```

### D7. Silhouettes

![Silhouettes](apercus/d07.webp)

- **Usage** : personne sans photo, ou personne fictive d'une maquette. 6 silhouettes pleines (`f1` `f2` `f3`, `m1` `m2` `m3`, dans `maquette-hub.html`), couleur mocha ou nuit de la famille, toujours `aria-hidden` (le nom est écrit à côté).
- **Maximum** : jamais à côté d'une vraie photo dans la même grille.

```html
<symbol id="f2" viewBox="0 0 200 250"
  ><path
    d="M56 100C50 50 76 38 100 38c26 0 50 14 44 62-2 30 6 56 14 80H42c8-24 16-50 14-80Z" /><ellipse
    cx="100"
    cy="98"
    rx="38"
    ry="46" /><path d="M6 250C10 204 48 176 100 170c52 6 90 34 94 80Z"
/></symbol>
<svg class="sil" viewBox="0 0 200 250" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <use href="#f2" />
</svg>
<style>
  .sil {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    fill: var(--sil, #2a2520);
  }
</style>
```

### D8. Formes flottantes

![Formes flottantes](apercus/d08.webp)

- **Usage** : les 4 formes de rôle (carré, triangle, losange, hexagone), pleines, contour ivoire 2 px, inclinées de −10° à +12°, petite ombre portée, autour d'un visuel. Couleur du rôle.
- **Maximum** : 4 par composition ; 1 composition par écran.

```css
.fm {
  position: absolute;
  width: 11%;
  height: 11%;
  rotate: 12deg;
}
.fm svg {
  width: 100%;
  height: 100%;
  fill: currentColor;
  filter: drop-shadow(0 4px 6px rgba(30, 6, 0, 0.4));
}
.fm1 {
  color: #7a2c96;
}
.fm2 {
  color: #14704e;
  rotate: -10deg;
}
.fm3 {
  color: #9a5a00;
}
.fm4 {
  color: #2a2520;
  rotate: 6deg;
}
/* symboles m-spec, m-dev, m-rel, m-part : stroke="#f7f3ea" stroke-width="2" */
```

### D9. Confettis qui flottent

![Confettis](apercus/d09.webp)

- **Usage** : écran de réussite seulement (message envoyé, inscription faite). 8 petites formes (rond, carré, triangle, étoile, anneau, trait) en safran, ivoire, framboise, corail, qui montent et tournent en 6 s.
- **Maximum** : 1 écran par parcours ; 8 formes ; immobiles si l'utilisateur coupe les animations.

```css
.cf {
  position: absolute;
  pointer-events: none;
  animation: flotte 6s ease-in-out infinite;
}
.cf.c1 {
  width: 20px;
  height: 20px;
  background: #ffb000;
  border-radius: 50%;
}
.cf.c3 {
  width: 26px;
  height: 26px;
  background: #ff4f7b;
  clip-path: polygon(50% 0, 100% 100%, 0 100%);
  animation-delay: -2s;
}
.cf.c4 {
  width: 16px;
  height: 16px;
  border: 4px solid #ffb000;
  border-radius: 50%;
  animation-delay: -3s;
}
@keyframes flotte {
  50% {
    transform: translateY(-14px) rotate(25deg);
  }
}
/* recette complète : .cf.c1 à .cf.c9 de maquette-contact.html */
```

### D10. Cachets ronds

![Cachets ronds](apercus/d10.webp)

- **Usage** : un chiffre clé ou une promesse de 6 mots au plus, dans un disque incliné posé à cheval sur un bord. Trois variantes : safran à double liseré (−11°), safran à pointillé intérieur (+9°, se redresse à −4° au survol), framboise à liseré ivoire (+12°).
- **Maximum** : 1 par écran, 3 par page.

```css
.stk {
  aspect-ratio: 1;
  border-radius: 50%;
  background: #ffb000;
  color: #14100e;
  rotate: -11deg;
  display: grid;
  place-content: center;
  text-align: center;
  font-weight: 800;
  line-height: 1.05;
  box-shadow:
    0 16px 26px -14px rgba(30, 6, 0, 0.8),
    inset 0 0 0 4px #ffb000,
    inset 0 0 0 6px rgba(20, 16, 14, 0.55);
}
.stk b {
  display: block;
  font-size: 2.9em;
  letter-spacing: -0.05em;
  line-height: 0.9;
}
.autocollant {
  position: relative;
  border-radius: 50%;
  background: #ffb000;
  rotate: 9deg;
  box-shadow: 0 10px 24px -8px rgba(20, 16, 14, 0.45);
  transition: rotate 0.3s;
}
.autocollant::before {
  content: "";
  position: absolute;
  inset: 6px;
  border-radius: 50%;
  border: 2px dashed #14100e;
}
.stk3 {
  border-radius: 50%;
  background: #b0174a;
  color: #fff;
  rotate: 12deg;
  border: 3px solid #f7f3ea;
  box-shadow: 0 14px 22px -12px rgba(60, 0, 20, 0.6);
}
```

### D11. Tampon de lieu

![Tampon de lieu](apercus/d11.webp)

- **Usage** : dans une illustration, un tampon ivoire : cercle pointillé brique, cercle encre, forme de rôle, nom de la ville en capitales 800, trait framboise. Incliné de −10°.
- **Maximum** : 1 par illustration.

```html
<g transform="rotate(-10)">
  <circle r="76" fill="#f7f3ea" />
  <circle
    r="66"
    fill="none"
    stroke="#b23f16"
    stroke-width="4"
    stroke-dasharray="3 8"
    stroke-linecap="round"
  />
  <circle r="56" fill="none" stroke="#14100e" stroke-width="3" />
  <text
    y="22"
    text-anchor="middle"
    font-family="Manrope"
    font-weight="800"
    font-size="34"
    fill="#14100e"
    >LYON</text
  >
  <path d="M-30 36h60" stroke="#b0174a" stroke-width="4" stroke-linecap="round" />
</g>
```

### D12. Pilules inclinées

![Pilules inclinées](apercus/d12.webp)

- **Usage** : étiquette de rôle (or, −2°) ; mention courte sur une tuile (safran, −3°) ; signature d'un portrait (encre à liseré safran, −8°).
- **Maximum** : 1 étiquette de rôle par page ; 1 pilule par carte.

```css
.etiquette {
  background: #e5a419;
  color: #14100e;
  font-weight: 700;
  border-radius: 999px;
  padding: 0.35rem 1.1rem;
  rotate: -2deg;
}
.vd {
  background: #ffb000;
  color: #14100e;
  font-weight: 800;
  font-size: 0.9375rem;
  border-radius: 999px;
  padding: 0.2rem 0.85rem;
  rotate: -3deg;
}
.stk2 {
  background: #14100e;
  color: #f7f3ea;
  font-weight: 800;
  rotate: -8deg;
  border-radius: 999px;
  padding: 0.5rem 1.1rem;
  border: 2px solid #ffb000;
  box-shadow: 0 12px 18px -10px rgba(0, 0, 0, 0.6);
}
```

### D13. Soleil

![Soleil](apercus/d13.webp)

- **Usage** : disque jaune clair → safran → braise qui s'efface au bord, derrière un portrait ou au coin d'une tuile brique, coupé par le bord.
- **Maximum** : 1 par écran.

```css
.soleil {
  border-radius: 50%;
  aspect-ratio: 1;
  background: radial-gradient(
    circle at 38% 36%,
    #ffd27a 0%,
    #ffb000 24%,
    #ff5a1f 62%,
    rgba(255, 90, 31, 0) 74%
  );
}
/* variante douce : radial-gradient(circle at 35% 35%,#f5b08f 0%,#eb8560 38%,#b23f16 72%) */
```

### D14. Halos

![Halos](apercus/d14.webp)

- **Usage** : deux taches de lumière aux coins d'une section sombre (braise en haut à gauche, framboise en bas à droite), ou très pâles sur le héros ivoire.
- **Maximum** : 2 halos par section ; aucun texte de moins de 24 px dessus.

```css
.carte-sec::before {
  content: "";
  position: absolute;
  z-index: -1;
  left: -10%;
  top: -10%;
  width: 60%;
  aspect-ratio: 1;
  background: radial-gradient(circle, rgba(255, 90, 31, 0.22), transparent 65%);
}
.carte-sec::after {
  content: "";
  position: absolute;
  z-index: -1;
  right: -12%;
  bottom: 8%;
  width: 55%;
  aspect-ratio: 1;
  background: radial-gradient(circle, rgba(176, 23, 74, 0.28), transparent 65%);
}
.hero::before {
  background:
    radial-gradient(800px 480px at 10% 0, rgba(255, 176, 0, 0.16), transparent 62%),
    radial-gradient(600px 420px at 0 105%, rgba(255, 79, 123, 0.1), transparent 62%);
}
```

### D15. Bandeau incliné double

![Bandeau incliné double](apercus/d15.webp)

- **Usage** : transition entre deux parties d'une page. Bande safran (+2,2°) derrière une bande encre (−2°) qui porte un titre géant. Variante qui défile (métiers, villes) : copie `aria-hidden`, pause au survol et au focus.
- **Maximum** : 1 par page.

```css
.ruban {
  position: relative;
  overflow: clip;
}
.ruban-s {
  position: absolute;
  left: -6%;
  right: -6%;
  top: 50%;
  height: clamp(5.5rem, 4rem + 6vw, 9rem);
  background: #ffb000;
  rotate: 2.2deg;
  translate: 0 -42%;
}
.ruban-i {
  position: relative;
  margin-inline: -5%;
  background: #14100e;
  color: #f7f3ea;
  rotate: -2deg;
  padding: clamp(1.1rem, 0.6rem + 1.6vw, 2rem) 5%;
  box-shadow: 0 24px 40px -24px rgba(20, 16, 14, 0.6);
}
.ruban-i .gros {
  font-weight: 800;
  letter-spacing: -0.045em;
  line-height: 0.95;
  color: #ffb000;
}
```

### D16. Carte inclinée

![Carte inclinée](apercus/d16.webp)

- **Usage** : UN appel fort par page (rejoindre, réserver). Grande carte safran inclinée de −2° (−1,5° sous 600 px), rayon 40 px, ombre ocre, bouton encre, mot d'accent brique foncé.
- **Maximum** : 1 par page.

```css
.rej {
  rotate: -2deg;
  background: #ffb000;
  color: #14100e;
  border-radius: 40px;
  padding: clamp(1.5rem, 1rem + 3vw, 4rem);
  box-shadow: 0 30px 50px -30px rgba(120, 60, 0, 0.55);
}
.rej .accent {
  color: #8c3010;
}
.rej .btn {
  background: #14100e;
  color: #fff;
}
@media (max-width: 599px) {
  .rej {
    rotate: -1.5deg;
  }
}
```

### D17. Ombres colorées

![Ombres colorées](apercus/d17.webp)

- **Usage** : l'ombre prend la teinte de la couleur voisine (framboise sous une carte posée sur le rose, ocre sous le safran, brique sous le bouton d'envoi). Grande, floue, décalée vers le bas. **Jamais noire et dure, jamais de contour noir.**
- **Maximum** : 1 ombre colorée par écran ; les autres cartes gardent l'ombre neutre.

```css
.cm {
  box-shadow:
    0 2px 4px rgba(42, 37, 32, 0.06),
    0 28px 50px -24px rgba(176, 23, 74, 0.45);
}
.rej {
  box-shadow: 0 30px 50px -30px rgba(120, 60, 0, 0.55);
}
.btn-env {
  box-shadow: 0 14px 26px -14px #b23f16;
}
.soft {
  box-shadow:
    0 1px 2px rgba(42, 37, 32, 0.06),
    0 14px 30px -18px rgba(42, 37, 32, 0.28);
} /* neutre */
```

### D18. Galets et disques numérotés

![Galets numérotés](apercus/d18.webp)

- **Usage** : étapes d'un parcours. Chiffre géant 800 sur un galet safran dessiné à la main (contact), ou disque encre à chiffre safran (hub).
- **Maximum** : 1 frise par écran ; 5 étapes au plus.

```html
<symbol id="blob" viewBox="0 0 76 76"
  ><path d="M38 4c14-1 29 6 33 20s-2 26-12 36-27 15-40 8S1 44 5 29 24 5 38 4Z" fill="#ffb000"
/></symbol>
<style>
  .num {
    position: relative;
    width: 64px;
    height: 64px;
    display: grid;
    place-items: center;
  }
  .num svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .num b {
    position: relative;
    font-size: 2.4rem;
    font-weight: 800;
    letter-spacing: -0.05em;
    color: #14100e;
  }
  .etapes b {
    width: 52px;
    height: 52px;
    border-radius: 50%;
    background: #14100e;
    color: #ffb000;
    display: grid;
    place-items: center;
    font-size: 1.6rem;
  }
</style>
```

### D19. Vagues et trajectoire

![Vagues et trajectoire](apercus/d19.webp)

- **Usage** : dans une illustration, deux petites vagues ivoire (trait de 4) pour dire le mouvement, et une trajectoire en pointillés ronds safran pour dire le chemin.
- **Maximum** : 2 vagues et 1 trajectoire par illustration.

```html
<path
  d="M70 70q15-12 30 0t30 0"
  fill="none"
  stroke="#f7f3ea"
  stroke-width="4"
  stroke-linecap="round"
/>
<path
  d="M92 90q15-12 30 0t30 0"
  fill="none"
  stroke="#f7f3ea"
  stroke-width="4"
  stroke-linecap="round"
  opacity=".6"
/>
<path
  d="M52 298C96 140 206 290 252 128"
  fill="none"
  stroke="#ffb000"
  stroke-width="6"
  stroke-linecap="round"
  stroke-dasharray="1 15"
/>
```

### D20. Trame de points et cadre pointillé

![Trame de points](apercus/d20.webp)

- **Usage** : fond d'une carte ou d'un schéma sur sombre (points ivoire tous les 22 px sur dégradé mocha) ; cadre en pointillés pour un encart (outre-mer, « à venir ») ; sur clair, séparateur en pointillés de 3 px.
- **Maximum** : 1 trame par écran.

```css
.carte {
  border-radius: 36px;
  border: 1px solid rgba(247, 243, 234, 0.14);
  background:
    radial-gradient(rgba(247, 243, 234, 0.17) 1.4px, transparent 1.6px) 0 0/22px 22px,
    radial-gradient(70% 60% at 62% 45%, #3b312a, #241f1b);
}
.reu {
  border-radius: 24px;
  border: 2px dashed rgba(247, 243, 234, 0.45);
  background: rgba(247, 243, 234, 0.07);
}
.autre {
  border-top: 3px dotted #d9cdb9;
}
/* grain plus fin : radial-gradient(rgba(255,255,255,.075) 1px,transparent 1.7px) 0 0/8px 8px */
```

### D21. Tuiles de rôle

![Tuiles de rôle](apercus/d21.webp)

- **Usage** : en-tête d'un groupe dans une grille. Dégradé de la couleur du rôle vers son sombre, forme géante ivoire (64 px), nom en 800, compteur en pastille safran.
- **Maximum** : 1 tuile par groupe.

```css
.role-t {
  border-radius: 28px;
  color: #fff;
  padding: clamp(1.25rem, 2vw, 1.75rem);
  min-height: 14rem;
}
.role-t.c-spec {
  background: linear-gradient(160deg, #9a3bbd, #7a2c96 45%, #4e1a62);
}
.role-t.c-dev {
  background: linear-gradient(160deg, #14704e, #0f5c40 45%, #0a3f2c);
}
.role-t.c-rel {
  background: linear-gradient(160deg, #8a5000, #744300 45%, #4f2e00);
}
.role-t.c-part {
  background: linear-gradient(160deg, #4a4038, #2a2520 50%, #14100e);
}
.role-t small {
  background: #ffb000;
  color: #14100e;
  border-radius: 999px;
  padding: 0.2rem 0.85rem;
}
```

### D22. Micro-mouvements

![Micro-mouvements](apercus/d22.webp)

- **Usage** : la flèche d'un bouton avance de 4 px au survol ; une carte cliquable se lève de 5 à 8 px ; le « + » rond d'une question tourne de 45° à l'ouverture ; une flèche ronde braise invite à descendre en sautant de 8 px ; les points de la carte pulsent (`onde`).
- **Maximum** : 1 flèche qui saute par page ; tout sous `prefers-reduced-motion: no-preference` ; **zéro JavaScript**.

```css
.btn svg {
  transition: translate 0.2s;
}
.btn:hover svg {
  translate: 4px 0;
}
@media (prefers-reduced-motion: no-preference) {
  .pc {
    transition: translate 0.25s;
  }
  .pc:hover {
    translate: 0 -8px;
  }
}
.faq details[open] summary::after {
  rotate: 45deg;
}
.fleche-b {
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: #ff5a1f;
  color: #14100e;
  box-shadow: 0 0 0 6px #faf8f3;
  animation: saute 1.8s ease-in-out infinite;
}
@keyframes saute {
  50% {
    transform: translateY(8px);
  }
}
@keyframes onde {
  0% {
    transform: scale(0.7);
    opacity: 0.6;
  }
  70%,
  100% {
    transform: scale(2.3);
    opacity: 0;
  }
}
```

### 8.23 Règles de cumul (à respecter en plus des maximums)

- **3 détails décoratifs au plus par écran**, sans compter l'italique serif des titres ni les micro-mouvements. Une composition de héros (D6) compte pour un.
- **2 éléments inclinés au plus par écran**, angles entre −11° et +12°. Jamais de texte courant incliné : seuls titres, cachets, pilules et cartes d'appel le sont.
- **Un seul souligné par écran** (D1 ou D2).
- **Liseré ivoire** (3 à 6 px) autour de tout élément posé sur un autre (arches, cachets, formes) : c'est lui qui donne l'effet « découpé ».
- Sur **téléphone**, on retire d'abord les décors (pilules secondaires, halos), jamais le texte utile ni les boutons.
- **Console, documents administratifs, e-mails** : aucun de ces détails, sauf D3 (titres de PDF) et D18 (frises).

---

## 9. Éléments de base

| Élément                  | Recette (maquette du hub)                                                                                                                                                                                                                                                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Rayons**               | cartes 24 px (28 px dès 768 px, `--r`) ; petites cartes 20 px ; tuiles 32 à 36 px ; carte d'appel 40 px ; pilules et boutons 999 px ; disques 50 %                                                                                                                                                                     |
| **Rayons sur le site**   | gardes CI `radius:check` (aucune valeur arbitraire de plus de 8 px dans `src/app` et `src/components`) et `anti-hex:check` : on passe par les jetons (`rounded-xl` 20 px, `rounded-2xl` 28 px, `rounded-full`) et par `bg-pep-or`, `text-pep-prune`…                                                                   |
| **Arc de section**       | `border-radius: 50% 50% 0 0 / var(--ed-h) var(--ed-h) 0 0`, `--ed-h: clamp(24px, 3.6vw, 48px)` (v4)                                                                                                                                                                                                                    |
| **Dégradé vedette**      | `linear-gradient(135deg, #8c3010, #b23f16 60%, #c24a1b)` ; tuile vedette `135deg, #8c3010 0%, #b23f16 52%, #e2491a 100%`                                                                                                                                                                                               |
| **Dégradés de famille**  | elle `135deg #8c1d5e → #b23f16` ; lui `160deg #1c5b38 → #0e2217`                                                                                                                                                                                                                                                       |
| **Boutons**              | `min-height: 56px` ; `padding: .85rem 1.75rem` ; rayon 999 px ; 700 ; flèche SVG 20 px. Principal : `#b23f16`, texte blanc, survol `#8c3010`. Secondaire : contour 2 px `#1a1815`, survol plein. Sur aplat brique ou sombre : fond ivoire chaud, texte `#8c3010`. Sur safran : fond encre. Pleine largeur sous 600 px. |
| **Pastille de service**  | pilule pêche, hauteur 48 px, picto 22 px + libellé 800, texte brique foncé ; survol brique plein, texte blanc                                                                                                                                                                                                          |
| **Champs de formulaire** | hauteur 56 px, rayon 18 px, contour 2 px `#7d7364`, fond ivoire ; focus : contour brique + halo pêche 5 px + contour de focus mocha ; étiquette « obligatoire » brique foncé, « facultatif » sable                                                                                                                     |
| **Focus**                | `outline: 3px solid #2a2520; outline-offset: 3px` ; ivoire sur fond sombre ou brique                                                                                                                                                                                                                                   |
| **Espacements**          | gouttière 16 / 32 / 48 px ; écart 12 / 16 / 20 px ; section `clamp(2.5rem, 2rem + 5.5vw, 7rem)` ; largeur 1320 px (1520 px dès 1600 px) ; grille 4, 8 puis 12 colonnes                                                                                                                                                 |
| **Animations**           | `onde`, `trace`, `saute`, `flotte`, `vole`, `defile`, apparition au défilement sous `@supports (animation-timeline: view())`. Zéro JavaScript.                                                                                                                                                                         |

---

## 10. Photos et illustrations

- **Photos de personnes** : de vraies personnes, avec leur **accord écrit** ; jamais de photo d'une personne sans accord. Portrait de face ou de trois quarts, regard vers l'objectif, épaules visibles, lumière naturelle chaude, fond simple et clair. Cadrage dans une **arche** (D5), `object-position: 50% 20%`.
- **Traitement des couleurs** : chaud et naturel, sans filtre ; blancs légèrement crème ; aucune dominante froide ou bleue ; pas de noir et blanc. On ne recolore pas une photo, on la pose sur un fond de la charte.
- **Photos de situation** (atelier, formation, bureau) : scènes de travail. Jamais « générée par IA ».
- **Photos du fondateur, Williams Jullin** : uniquement ses vraies photos, tirées de sa banque officielle (dépôt interne des plans, `charte/photos-fondateur/`, 15 photos au 05/12/2026), **sans aucune mention « Mise en situation »**. **Jamais deux fois la même photo** sur une même page, un même e-mail ou un même document, et on varie d'une page à l'autre. Exception : le **portrait officiel** (photo n° 15, veste beige) pour la signature d'auteur des articles et la fiche Google. Logo jamais incrusté dans la photo (la photo seule, le logo se pose à côté). Règle propre au fondateur : la photo d'un collaborateur peut revenir plusieurs fois sur sa page.
- **Photos à fournir par Will** (manquent encore) : un portrait de face sur fond uni clair (format 4:5) ; une photo en formation devant un groupe (16:9) ; une photo en visio (16:9) ; une photo en extérieur en ville (16:9). Will les donne, on les rogne et on les range dans la banque.
- **Interdits** : photos de banque d'images (poignée de main, réunion souriante, mains sur clavier), 3D isométrique, ampoules, fusées, engrenages, cerveaux en fil de fer, réseaux lumineux, texte incrusté dans l'image, visages réalistes fabriqués.
- **Illustrations** : vectorielles, aplats de la charte, formes simples et un peu dessinées à la main ; reprennent les détails D7, D8, D11, D13, D19. 40 % au moins de vide. Aucun bleu.
- **Sans photo** : silhouette (D7) dans une arche, jamais un avatar générique.
- **Formats** : AVIF puis WebP par `next/image` ; 16:9 (héros), 1:1, 4:5 (portrait), 1200 × 630 (partage). Texte alternatif qui dit ce qu'on voit, ou `alt=""` si décoratif.

---

## 11. Icônes et pictogrammes

- **Style** : trait seulement, **2 px**, bouts et angles **arrondis** (`stroke-linecap/linejoin: round`), `fill: none`, `stroke: currentColor`, grille de 24 × 24. Une icône par idée, la même partout.
- **Sources** : sprite de symboles SVG en ligne (maquettes) ; sur le site, `lucide-react` (déjà utilisé) avec `strokeWidth={2}`. Aucune autre bibliothèque, aucun émoji comme visuel.
- **Tailles** : 20 à 22 px dans un bouton ou une pastille ; 28 px en texte ; 32 px en tuile ; 40 à 52 px dans une étape ; 64 px en tuile de rôle.
- **Couleurs** : brique, brique foncé, ou couleur de la tuile ; sur aplat, icône blanche dans une **tuile de 60 px à 20 px de rayon** (`.tl .ib`) ou icône brique foncé dans un **disque ivoire de 76 px** (`.tv .ico-b`). Contraste 3:1 au moins.
- **Formes de rôle** : carré, triangle, losange, hexagone (§ 5.3), pleines, contour ivoire.
- **Accessibilité** : `aria-hidden="true"` si un texte dit déjà la chose ; sinon un nom accessible. Cible tactile de 44 px.

---

## 12. Graphiques et chiffres

**Palette des graphiques** : 6 couleurs, dans cet ordre, sans bleu.

| #   | Sur fond clair          | Sur mocha |
| --- | ----------------------- | --------- |
| 1   | Orange brique `#b23f16` | `#eb8560` |
| 2   | Prune `#8c1d5e`         | `#d97bb0` |
| 3   | Or `#e5a419`            | `#f2c867` |
| 4   | Vert profond `#1c5b38`  | `#6fbf8c` |
| 5   | Anis `#bcc93c`          | `#d6df7a` |
| 6   | Taupe `#7a6a5c`         | `#b5aa9c` |

- Une seule série : orange brique seul.
- Toujours doubler la couleur par une étiquette directe ou un motif ; or et anis s'étiquettent en `#1a1815`.
- Grilles et axes : `#e5ddc8` sur clair, `#4a4239` sur mocha.
- **Chiffres clés** : Manrope 800, `letter-spacing: -.05em`, interligne .9, 3 à 12 rem ; chiffre en brique sur clair, safran ou or sur sombre ; libellé court (3 à 5 mots) dessous, en 700. Un chiffre = une source vérifiable.

---

## 13. Déclinaisons par support

Chaque support a sa mini-grille. Ce qui est marqué **[À VALIDER PAR WILL]** est une proposition tirée de la maquette du hub, faute de source existante (liste au § 21).

### 13.1 Pages du site

- **Format** : de 320 px à 1920 px ; contrôle à 360 × 740 et 1440 × 900. Largeur de contenu 1320 px.
- **Marges** : gouttière 16 px (téléphone), 32 px (tablette), 48 px (ordinateur).
- **Fonds** : § 6. **Texte** : corps 16 px au moins, légendes 14 px au moins.
- **Logo** : en-tête, à gauche, 44 px de haut ; rappel au pied.
- **Mini-grille** : la grille du § 1.3.

### 13.2 E-mails

- **Format** : 600 px de large ; rendu vérifié en mode sombre du client.
- **Fonds** : ivoire `#faf8f3`, carte blanche à 24 px de rayon ; un seul bandeau d'appoint au plus (pêche ou or doux, texte `#1a1815`).
- **Texte** : `#1a1815`, secondaire `#524b41` ; corps 16 px, titres 24 px en 800. Polices `Manrope, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`.
- **Bouton** : `#b23f16`, texte blanc, 48 px de haut ; lien `#b23f16`, `#8c3010` au survol. **Plus de `#c24a1b`, `#cf5527`, `#d1561f`, `#f6f1e8`, ni de liens bleus.**
- **Logo** : PNG, en-tête, 160 px de large au moins. Pied : « Axion-IA.com », et « AXION IA SAS » dans la mention légale.
- **Mini-grille** : un seul bouton principal ; aucune image porteuse de texte ; texte alternatif du logo « Axion-IA.com » ; vouvoiement.

### 13.3 PDF : guides, livrets, contrats, attestations

- **Format** : A4 portrait (210 × 297 mm) ; présentations en A4 paysage.
- **Marges** : 18 mm (écran) ; 20 mm en version impression, dont 5 mm de sécurité.
- **Couverture** : mocha avec halo brique, logo pour fond sombre, titre ivoire chaud en Manrope 800 avec un mot en Fraunces italique corail (D3).
- **Pages intérieures** : ivoire ; encadrés sable ou pêche à liseré brique de 4 px ; aucun encadré bleu (le `#E8F0FA` / `#1F5FA8` du plan « PDF 2027 » est remplacé).
- **Texte** : corps 10,5 pt au moins, légendes 8 pt au moins, titres en 800.
- **Logo** : couverture et en-tête ; pied « Axion-IA.com · AXION IA SAS · Page X/Y ».
- **Documents réglementaires** (conventions, attestations, certificats de réalisation) : un gabarit dédié par type, mentions légales exactes, polices embarquées, PDF/A-1b pour l'archivage, filigrane « COPIE » si c'est une copie, QR de vérification. Mise en page sobre : socle seul, pas de détail décoratif.
- **Couleurs dans le code** : `@react-pdf/renderer` ne lit pas les variables CSS. Les couleurs viennent d'**un seul module** miroir des jetons, avec un test de parité (modèle : `src/lib/brand/couleurs-marque.ts`).
- **Supports de formation** : support participant (remis en fin de session), fiches de prompts par profil (1 page recto), attestation et certificat ; livret participant imprimable A4 ; fiche mémo A4 recto verso.
- **Version impression** : CMJN, profil Fogra39 ; fond perdu de 3 mm ; aplats sombres réservés à la couverture ; noir de texte `#1a1815` (jamais un aplat d'encre sur une page intérieure).
- **Mini-grille** : aucun bleu ; « Axion-IA.com » partout sauf la raison sociale ; pagination ; contraste 4,5:1 ; impression testée en niveaux de gris.

### 13.4 Documents commerciaux : devis, présentations

- **Devis** : A4 portrait, gabarit PDF du § 13.3, sans couverture mocha ; en-tête ivoire avec logo couleur à gauche ; montants en Manrope 800 ; total sur bandeau pêche ; **TVA toujours affichée**.
- **Présentations** : 16:9 (1920 × 1080) **[À VALIDER PAR WILL]** ; une idée par diapositive, 30 mots au plus, un visuel par diapositive, chiffres géants ; fonds en alternance ivoire, mocha, aplat d'appoint ; titre 48 px au moins, texte 24 px au moins ; logo + numéro en pied.
- **Mini-grille** : 2 couleurs d'appoint au plus par document ; aucune promesse au-delà du catalogue ; vouvoiement.

### 13.5 Réseaux sociaux

Règles communes : fond ivoire ou mocha + **un** aplat d'appoint au plus ; logo officiel dans un coin, avec sa zone de protection ; « Axion-IA.com » en pied, Manrope 700 ; titres Manrope 800, **26 px au moins** sur un visuel de 1080 px, un mot en Fraunces italique de couleur ; 25 mots au plus par visuel (hors carrousel) ; un détail du § 8 au plus par visuel ; aucun bleu.

| Plateforme            | Formats (px)                                                                            | Fond                                                             | Texte                                                                          | Logo et marque                                                             |
| --------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| **Pinterest**         | épingle 1000 × 1500 (2:3)                                                               | ivoire ; aplat or, pêche ou prune pour une série                 | titre `#1a1815` 800, mot-clé souligné (D1)                                     | logo en haut ou en bas, centré ; « Axion-IA.com » dans le texte alternatif |
| **LinkedIn**          | post 1200 × 627 ; carrousel 1080 × 1350 ; carré 1080 × 1080                             | couverture mocha à halo brique ; pages ivoire et sable alternées | ivoire chaud sur mocha ; chiffres brique ou or                                 | logo en couverture ; « Axion-IA.com » en pied de chaque page               |
| **Instagram**         | 1080 × 1350 ; 1080 × 1080 ; story et reel 1080 × 1920                                   | ivoire, mocha, ou aplat de famille                               | idem                                                                           | logo en couverture ; zone sûre 250 px en haut et en bas (stories)          |
| **TikTok**            | 1080 × 1920                                                                             | mocha ou encre, halos                                            | sous-titres Manrope 800 ivoire chaud, contour mocha ; mot fort en or ou corail | logo en carte de fin ; zone sûre 150 px à droite, 400 px en bas            |
| **YouTube**           | miniature 1280 × 720 ; Shorts 1080 × 1920 ; bannière 2560 × 1440 (zone sûre 1546 × 423) | aplat orange brique **uni** ou mocha                             | titre ivoire chaud 800, 4 mots au plus                                         | logo en coin ; photo détourée                                              |
| **Facebook**          | post 1200 × 630 ou 1080 × 1350 ; couverture 1640 × 624 (zone sûre centrale)             | ivoire ou mocha                                                  | idem LinkedIn                                                                  | logo rond en avatar ; jamais sur la couverture si l'avatar le montre déjà  |
| Avatar de profil      | 400 × 400 au moins                                                                      | —                                                                | —                                                                              | `axion-ia-logo-format-cercle-avatar-profil-linkedin-reseaux`               |
| Image de partage (OG) | 1200 × 630                                                                              | ivoire ou mocha                                                  | titre 800                                                                      | logo, et « Axion-IA.com » écrit                                            |

Les formats des plateformes changent : les revérifier au moment de créer un gabarit.

**Mini-grille** : lisible en vignette de 300 px ; un seul message ; aucun texte dans la zone non sûre ; pas de point d'exclamation dans une publication d'apporteurs.

### 13.6 Vidéos

- **Formats** (Studio) : 1080 × 1920, 1080 × 1350, 1080 × 1080, 1920 × 1080.
- **Ouverture** : 2 s au plus, titre en Manrope 800 avec un mot en Fraunces italique, sur mocha ou ivoire, souligné qui se trace (D2) **[À VALIDER PAR WILL]**.
- **Fermeture** : carte de fin de 3 s, logo officiel sur ivoire, « Axion-IA.com » écrit en dessous **[À VALIDER PAR WILL]**.
- **Sous-titres** : toujours présents ; Manrope 800, ivoire chaud avec contour mocha, 2 lignes et 32 caractères par ligne au plus ; mot fort en or ou corail ; dans la zone sûre.
- **Bandeaux** (nom, lieu) : pilule inclinée (D12), encre à liseré safran, texte ivoire chaud.
- **Rythme** : un plan ou un texte toutes les 2 à 4 s ; pas d'effet de transition tape-à-l'œil ; coupes franches.
- **Musique** : instrumentale, sans paroles, sous la voix (−18 dB environ sous la parole) **[À VALIDER PAR WILL]**.
- **Style « tableau »** : fond sable `#f0e9da`, encre `#1a1815`, accent `#b23f16` ; remplace la palette ardoise `#110A05` / `#E9DCC8` / `#B44F29`. Annotation manuscrite permise (Caveat, Kalam).
- **Mini-grille** : lisible sans le son ; logo à la fin ; aucun bleu ; voix off « Axion I A point com ».

### 13.7 Visuels des challenges apporteurs

- Un challenge est une **invitation libre** : jamais de compte à rebours, de rareté, de reproche, de classement publié ni de compteur de progression (§ 2 ; filtre `formulesInterdites`).
- **Format** : carré 1080 × 1080 et story 1080 × 1920, même gabarit que les réseaux (§ 13.5) **[À VALIDER PAR WILL]**.
- **Fond** : ivoire ou safran ; un cachet rond (D10) avec la récompense en 6 mots au plus ; jamais de rouge d'alerte, de chronomètre ou de jauge.
- **Logo** : en pied ; prénom de la personne au plus, jamais de nom de famille.
- **Mini-grille** : le texte passe `formulesInterdites` ; pas de « ! » ; aucune somme hors grille de `pricing.ts`.

### 13.8 Console et espaces (client, collaborateur, stagiaire)

- **Couleurs de la charte**, **design plus sobre admis** : socle seul (ivoire, sable, blanc, mocha, texte), orange brique comme **seule couleur d'action**, couleurs de rôle avec forme pour les étiquettes. Système détaillé : `docs/admin-design-system.md` du site.
- Pas de détails du § 8 (sauf D18 dans un parcours). Rayons 8 à 12 px admis. Texte 14 px au moins, tableaux 13 px au moins.
- Le bleu d'information et l'anneau de focus bleu de `admin.css` sont à remplacer (chantier à part).
- **Mini-grille** : une seule couleur d'action ; états vide, chargement, erreur, succès écrits ; focus visible ; « Axion-IA.com » dans les textes visibles.

### 13.9 Signatures e-mail

Base : la signature Zoho actuelle (relevée le 05/12/2026), mise à la charte :

- Bloc texte en tableau, 480 px de large au plus, trait vertical à gauche 3 px `#b23f16` (au lieu de `#c24a1b`).
- « L'équipe Axion-IA.com » en Fraunces (repli Georgia) gras 16 px `#1a1815`.
- Accroche en italique 12,5 px `#524b41` : « Vous entendez parler d'IA partout et ne savez plus par où commencer ? On fait le tri, et on s'en occupe pour vous, de bout en bout. »
- Services en 12 px gris : « Audit IA · Implémentation de systèmes automatisés · Formation · Coaching 1-to-1 ».
- contact@axion-ia.com · **axion-ia.com** (gras `#b23f16`) ; « Prendre rendez-vous : axion-ia.com/fr/appel » (gras `#8c3010`) ; LinkedIn · Facebook (`#8c3010`).
- Dernière ligne 11 px gris : « AXION IA SAS · interventions dans toute la France » (raison sociale réglementaire, inchangée).
- Will la met à jour à la main dans Zoho (texte prêt à coller fourni par le pilote).

### 13.10 Imprimés

- **Cartes de visite** : plus tard, sur demande de Will. Règles le moment venu : 85 × 55 mm, fond perdu 3 mm, socle et logo de la charte, « Axion-IA.com » en brique.
- **Kakémonos** : pas prévus (Will n'en a pas besoin pour l'instant).
- **Flyers** (existants, `src/content/imprimes.ts`) : A5, 148 × 210 mm, 3 mm de fond perdu ; fichier à convertir en CMJN Fogra39 avant impression.
- **Mini-grille** : épreuve imprimée vérifiée ; aucun bleu ; aucune revendication de certification non délivrée.

---

## 14. Accessibilité

- **Contrastes** : 4,5:1 pour le texte courant ; 3:1 pour le texte de 24 px et plus (ou 19 px en gras), les icônes, les contours de champs et les éléments d'interface. Seuls les couples du § 5.4.
- **Tailles minimales** : corps 16 px à l'écran (15 px pour une légende) ; 14 px pour une mention ; cible tactile de 44 × 44 px ; boutons de 56 px. Impression : 10,5 pt (corps), 8 pt (mention).
- **Couleur jamais seule** : forme + libellé pour les rôles ; étiquette directe pour les graphiques.
- **Mouvement réduit** : toute animation sous `prefers-reduced-motion: no-preference` ; l'état final est l'état par défaut ; une case « Couper les animations » au pied des pages animées.
- **Décors** : `aria-hidden="true"` sur toute forme, silhouette, cachet doublé ou copie de bandeau ; le texte reste lisible sans eux.
- **Focus** : contour de 3 px visible sur tous les fonds.
- **Langue** : `lang="fr"` ; texte alternatif qui dit l'information, pas le décor.

---

## 15. Jetons CSS prêts

Ajoutés dans `src/app/globals.css` du site (PR « Charte Axion-IA.com »), **sans être utilisés** pour l'instant. Les jetons existants ne bougent pas.

```css
@theme {
  /* Famille « elle » */
  --color-pep-prune: #8c1d5e;
  --color-pep-prune-light: #d97bb0;
  --color-pep-prune-soft: #f6dcea;
  --color-pep-or: #e5a419; /* LE jaune or de l'étiquette — fond ; texte #1a1815 dessus */
  --color-pep-or-light: #f2c867;
  --color-pep-or-soft: #fbeccb;
  --color-pep-creme-abricot: #fff3e6;
  /* Famille « lui » */
  --color-pep-vert: #1c5b38;
  --color-pep-vert-light: #6fbf8c;
  --color-pep-vert-soft: #d9ecdf;
  --color-pep-anis: #bcc93c;
  --color-pep-anis-light: #d6df7a;
  --color-pep-anis-soft: #eef2c4;
  --color-pep-creme-lin: #f7f9ee;
  /* Touches vives et douces (hub, contact) */
  --color-pep-safran: #ffb000;
  --color-pep-braise: #ff5a1f;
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

- Ils complètent `--color-bg`, `--color-sand`, `--color-mocha`, `--color-ink`, `--color-terracotta*`, `--color-fg*`, `--color-ochre*`.
- `--color-plum` et `--color-sage` sont des accents **sourds** hérités ; `--color-pep-*` sont les teintes vives.
- **`--color-primary` (bleu `#1a4dd9`) est hérité.** Jamais dans une page neuve ; son retrait est un chantier à part.

Page de personne :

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

## 16. Adapter une page existante, pas à pas

1. **Lire la page comme un visiteur pressé** : captures à 360 et 1440 px ; repérer les écrans où le texte occupe plus de la moitié.
2. **Nom** : chaque « Axion-IA », « Axion IA », « AxionIA » du texte devient « Axion-IA.com » (pas les URL, pas la raison sociale).
3. **Voix** : vouvoiement, phrases courtes, aucun mot interdit (§ 2).
4. **Réponse courte** : environ 40 mots sous le H1 (V9).
5. **Couper** : tout paragraphe de plus de 40 mots devient liste, carte ou deux phrases (V1) ; le reste va dans un bloc repliable ou la FAQ (V11).
6. **Une idée, un visuel** : picto, chiffre ou pastille (V6) ; énumérations en cartes ou frise (V7).
7. **Titres** : 8 mots au plus (V8) ; un mot en italique serif de couleur (D3), et un souligné à la main sur le H1 (D1).
8. **Fonds** : alternance (V5) ; une ou deux sections en aplat d'appoint ; mocha ou encre une fois sur trois environ.
9. **Couleurs** : tout bleu devient orange brique (actions) ou mocha (fonds) ; `#c24a1b` devient `#b23f16` ; touches d'appoint par jetons `--color-pep-*` (15 % au plus).
10. **Héros** : aplat brique débordant ou mocha avec halos, H1 en 800, un cachet ou une étiquette, deux boutons au plus.
11. **Détails** : choisir dans le § 8, dans les maximums du § 8.23. Retirer contours noirs et capitales espacées.
12. **Contrôler** : grille du § 1.3, contrastes du § 5.4, budgets de performance.
13. **Livrer** une page à la fois ; garder le texte SEO, repliable ; JSON-LD au mot près.

---

## 17. Gouvernance

- **Version en vigueur** : 2.0 du 05/12/2026.
- **Comment demander un changement** : on écrit la demande (ce qui change, pourquoi, une capture). **Will décide.** Puis on modifie **d'abord cette charte** (les deux copies, privée et publique, dans le même lot), on ajoute une ligne au journal, et **seulement ensuite** les pages, e-mails, gabarits ou le Studio. Aucune page ne change de style avant la charte.
- **Comment adapter une page existante** : § 16.
- **Qui fait quoi** : la session qui modifie la charte met aussi à jour `docs/charte/charte-axion-ia-com.html` et les aperçus si une recette du § 8 change, et la liste des changements du Studio si le Studio est concerné.

### Journal des changements

| Version | Date       | Changement                                                                                                                                                                                                                                                                                                                                               |
| ------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.0     | 05/12/2026 | Charte unique : règle d'or, pages visuelles d'abord, socle, palette d'appoint, contrastes, réseaux, e-mails, PDF, jetons.                                                                                                                                                                                                                                |
| 2.0     | 05/12/2026 | Finition : 22 détails modernes du hub inventoriés (aperçu, code, usage, maximum) ; mot d'accent en Fraunces italique de couleur (correction) ; voix et ton ; logo complet ; photos et illustrations ; icônes ; déclinaisons par support (10) ; accessibilité ; gouvernance ; garde-fous proposés ; absorption de la PR #3054 ; anciennes chartes vidées. |

---

## 18. Garde-fous automatiques proposés (non installés sans ordre de Will)

| Garde-fou                                              | Ce qu'il vérifie                                                                                                                                                                                                         | État                                                                                                                 |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| **Aucun hex hors jetons**                              | aucun code couleur en dur dans `src/app` et `src/components`                                                                                                                                                             | **existe** : `pnpm anti-hex:check` (`scripts/check-anti-hex.sh`)                                                     |
| **Aucun bleu de marque**                               | dans les fichiers ajoutés ou modifiés d'une PR : aucune classe `bg-primary`, `text-primary`, `ring-primary`, `border-primary`, aucun `--color-primary`, aucun hex de teinte 170° à 260° et de saturation de plus de 25 % | proposé : script `scripts/check-aucun-bleu.ts`, d'abord en avertissement, bloquant quand le bleu restant sera retiré |
| **« Axion-IA.com » dans les nouveaux textes visibles** | dans les lignes ajoutées de `messages/*.json`, `src/content/**` et du texte JSX : aucun « Axion-IA » non suivi de « .com », « Axion IA », « AxionIA », hors URL, `axion-ia.com` et « AXION IA SAS »                      | proposé : script `scripts/check-nom-axion-ia-com.ts`, en avertissement tant que `brand.ts` n'a pas basculé           |
| Contrastes                                             | couples de jetons                                                                                                                                                                                                        | **existe** : `pnpm contrast:check`                                                                                   |
| Rayons                                                 | pas de rayon arbitraire de plus de 8 px                                                                                                                                                                                  | **existe** : `pnpm radius:check`                                                                                     |

---

## 19. Contradictions reprises de la PR #3054 (et leur sort)

La PR #3054 (« charte v4 » tirée du code de `/fr/equipe`) est **remplacée** par ce document ; sa page `docs/design/charte-v4.html` est refaite depuis la maquette du hub (`docs/charte/charte-axion-ia-com.html`). Ses 27 contradictions, tranchées par la référence (la maquette du hub) :

| #   | Contradiction                                                  | Sort                                                                                              |
| --- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1   | Anneau de focus global bleu                                    | Focus mocha 3 px (ivoire sur sombre), § 9. Retrait du bleu : chantier à part.                     |
| 2   | `Button` par défaut bleu                                       | Le principal est orange brique (§ 9) ; le défaut du composant change dans le chantier « bleu ».   |
| 3   | Doctrine v3 : bleu seule couleur du bouton principal           | Périmé : aucun bleu (§ 6).                                                                        |
| 4   | Lien bleu dans `FaqAccordion`                                  | À passer en brique foncé (chantier « bleu »).                                                     |
| 5   | Halos globaux contenant du bleu                                | Halos braise, framboise, safran seulement (D14).                                                  |
| 6   | `--color-primary`, `--color-info`, `--color-accent-*` déclarés | Hérités ; jamais dans une page neuve (§ 15).                                                      |
| 7   | Terracotta `#c24a1b` restant                                   | `#b23f16` ; `#c24a1b` en bout de dégradé seulement (§ 4).                                         |
| 8   | `--color-fg-muted` `#6b6155` contre `#5a4f44`                  | `#5a4f44` (§ 4).                                                                                  |
| 9   | Rapports de contraste de v3 périmés                            | Seul le § 5.4 fait foi.                                                                           |
| 10  | Ocre et prune utilisés sans arbitrage                          | Couleurs de rôle et familles fixées aux § 5.1 et 5.3.                                             |
| 11  | Couleur par module de v3                                       | Abandonnée : familles et rôles seulement.                                                         |
| 12  | Brique sur sable 4,81:1                                        | Permis (au-dessus de 4,5) ; brique foncé pour les petits liens sur sable.                         |
| 13  | Trois valeurs de H1                                            | Échelle de la maquette du hub (§ 7).                                                              |
| 14  | Sur-titres en capitales espacées                               | Supprimés : plus de capitales espacées (§ 7).                                                     |
| 15  | Tailles hors échelle (`text-[15px]`…)                          | Échelle du § 7 ; 14 px au moins.                                                                  |
| 16  | Graisses Manrope non chargées (500, 700)                       | Charger Manrope variable 200-800 (chantier « polices »).                                          |
| 17  | Inter chargé par la console                                    | Interdit (§ 7) ; à retirer de la console.                                                         |
| 18  | Rayons 12 px contre 28 px                                      | § 9 : 24-28 px (cartes), via jetons.                                                              |
| 19  | Fiche d'auteur persona en styles en ligne                      | À refaire au § 16.                                                                                |
| 20  | `hover:shadow-sm` froide                                       | Ombres chaudes ou colorées seulement (D17).                                                       |
| 21  | Hub sans alternance de fonds                                   | V5 obligatoire.                                                                                   |
| 22  | Deux styles de FAQ                                             | Un seul : cartes blanches, « + » brique qui tourne, ouverte en pêche (D22).                       |
| 23  | Liens soulignés ou non selon le composant                      | Soulignés, `text-underline-offset: 3px`, brique foncé ; liens d'action en 800, trait de 2 à 3 px. |
| 24  | Largeur 1520 / 1366 / 1920 px                                  | 1320 px, 1520 px dès 1600 px (§ 9).                                                               |
| 25  | Nom d'easing incohérent                                        | Hors charte : `--ease-out-editorial` reste.                                                       |
| 26  | Points de rupture                                              | 600, 768, 900, 1100, 1280 px (maquette du hub) ; jetons du site inchangés.                        |
| 27  | Performance non mesurée                                        | Budgets de `AGENTS.md` dans la grille § 1.3.                                                      |

---

## 20. Ce qui ne change pas sans décision de Will

- Le logo, l'orange brique `#b23f16`, l'ivoire `#faf8f3`, le mocha `#2a2520`, la police Manrope.
- La règle d'or « Axion-IA.com ».
- L'absence de bleu.
- Le principe « pages visuelles d'abord ».

## 21. Ce que Will doit valider

**Points ouverts** :

1. **Cartes de personnes du hub** : framboise et mandarine (maquette du hub) ou famille de la personne (v4, prune ou vert) ? Proposition : la famille de la personne.
2. **Palette du Studio** (« colonne 4 » du 07/11) : remplacée par le socle ; alignement préparé à part, appliqué après accord.
3. **Anciens visuels de publication** (`#110A05`, `#B44F29`, Montserrat, Inter) : remplacés par le § 13.5.
4. **Couleur du navigateur** (`theme_color`, `themeColor`, aujourd'hui `#c24a1b`) : encre `#14100e` comme le hub, ou `#b23f16` ?
5. **Bleu du site** (`--color-primary`, environ 375 usages) : refonte page par page (§ 16).
6. **Charte PDF Qualiopi v1** gelée (bleu `#1F5FA8`) : une v2 alignée sur le § 13.3 ?

**Propositions marquées [À VALIDER PAR WILL]** (aucune source n'existait) : gabarit de présentation 16:9 (§ 13.4) ; ouverture, fermeture et musique des vidéos (§ 13.6) ; gabarit des visuels de challenges (§ 13.7) ; gabarit de présentation à construire « à l'extrême perfection », très visuel, après la charte (chantier à part). Signature e-mail : tranchée (§ 13.9). Cartes de visite : plus tard. Kakémonos : non.

## 22. Documents remplacés

Chacun est **vidé** et ne garde qu'une ligne de renvoi ici. Exception : un document cité par du code ou des tests garde son fichier, avec le renvoi en tête et sa section couleurs retirée. L'ancien texte reste dans l'historique git.

**Dépôt du site `axion-ia`** :

| Document                                                                                                                                | Traitement                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `Design.md`                                                                                                                             | cité par du code (`scripts/check-radius.ts`, `ci.yml`, commentaires) : renvoi en tête, palette (§ 2) retirée |
| `_AUDIT/visual-style-guide.md`                                                                                                          | vidé, une ligne de renvoi                                                                                    |
| `docs/adr/0002-design-pivot-editorial-v3.md`                                                                                            | cité par du code (`src/app/[locale]/design/page.tsx`) : renvoi en tête, sections couleurs retirées           |
| `.claude/skills/axionia-qualiopi/reference/03-design-charte.md`                                                                         | vidé, une ligne de renvoi ; ses règles PDF et supports sont reprises au § 13.3                               |
| `docs/design/charte-v4.html` et `Design.md` v4 (PR #3054)                                                                               | **remplacés** par ce document et `docs/charte/charte-axion-ia-com.html` ; la PR sera fermée par le pilote    |
| `docs/design/gabarits-articles/PLAN.md`, `docs/admin-design-system.md`                                                                  | compatibles ; renvoi ajouté                                                                                  |
| `src/content/press.ts` `BRAND_PALETTE`, `src/server/qualiopi/documents/charte/v1/couleurs.ts`, gabarit d'e-mail, images OG, `admin.css` | **code** : à aligner par leurs chantiers (couleurs codées en dur)                                            |

Les documents internes remplacés (notes et chartes de travail, Studio, anciennes chartes conservées hors dépôt) sont listés dans la copie interne de cette charte.
