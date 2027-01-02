# Charte Axion-IA.com : le document unique

**Version 3.13, 02/01/2027.** C'est la seule source de vérité pour tout ce qu'on crée ou modifie : site, e-mails, PDF, documents commerciaux, réseaux sociaux, vidéos, console, Studio, imprimés. Toutes les autres chartes sont vidées et renvoient ici (liste au § 22).

- Copie dans le dépôt du site : `docs/charte/CHARTE-AXION-IA-COM.md`, avec la **page visuelle** `docs/charte/charte-axion-ia-com.html` (chaque recette et chaque bloc montrés en vrai) et les aperçus `docs/charte/apercus/`.
- Original : dans un dépôt interne.

La copie du site est **publique**, car le dépôt du site est public. Elle est identique à celle-ci, sauf la liste nominative des documents internes remplacés (§ 22). Une modification se fait dans les deux à la fois (§ 17).

**Référence visuelle** (maquettes du dépôt interne) : la charte se fait à partir de la **nouvelle maquette du hub**, `final/maquette-hub.html`, jugée « parfaite ». Elle est complétée par `final/maquette-contact.html` et par les maquettes v4 validées (`v4/maquette-collaboratrice.html`, `v4/maquette-collaborateur-homme.html`), qui fixent les familles d'appoint et le jaune or. **Jamais à partir du code actuel du site.**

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

> « Toutes nos pages vont être très visuelles, pas trop textuelles, jouer sur les couleurs pour vraiment être visuel. » (la direction, 05/12/2026)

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
- [ ] **Chaque section est un bloc B (§ 8 bis) ou une exception justifiée**, écrite en commentaire dans le code ; la page suit la recette de son type.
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
| Méthode (mocha)                   | « Repérer, Mettre en place, Faire durer. » en trois couleurs                                                                                                                           | D4                                   |
| Rejoindre (ivoire)                | Carte safran inclinée, cachet framboise, 3 disques numérotés                                                                                                                           | D10, D16, D18                        |
| FAQ (ivoire)                      | 4 questions repliables, « + » qui tourne                                                                                                                                               | V11, D22                             |

En blocs (§ 8 bis) : B1 + B2, B11, B9, B19, B10 et la devise D4, B15, B12.

---

## 2. Voix et ton

| Règle                                                                   | Détail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vouvoiement, partout**                                                | Site, e-mails, réseaux, vidéos, documents, console côté clients et collaborateurs. Le tutoiement est refusé par le contrôle `detecterTutoiement` (`src/server/content-gen/quality/vouvoiement.ts`). Sur une page de personne, la personne parle en « je » et vouvoie le lecteur.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Phrases courtes**                                                     | Une idée par phrase. Visé : 15 mots en moyenne, 25 au plus. Verbes actifs, mots de tous les jours, aucun jargon non expliqué.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Qui nous sommes**                                                     | « Axion-IA.com, **entreprise française** » (SAS). Ses partenaires de terrain sont des **« collaborateurs Axion-IA.com »** et des **« collaboratrices Axion-IA.com »**. Côté clients, JAMAIS « indépendant(e) », « freelance » ni « apporteur d'affaires » (ça baisse la crédibilité) ; le statut est dit une seule fois par page, discrètement, en petit en bas : « Les collaborateurs d'Axion-IA.com exercent sous leur propre statut professionnel. » **L’équipe suit le dossier :** du premier échange à la mise en place, c’est l’ÉQUIPE d’Axion-IA.com qui suit le dossier du client. Jamais « un seul interlocuteur », « interlocuteur unique », « toujours la même personne » ni « toujours le même » (le mot « interlocuteur » seul reste permis). Jamais « vous parlez aux personnes qui réalisent la mission » ni « sans intermédiaire ». Ces mots restent permis dans les textes réglementaires (contrat, accord, avenant, mentions légales), la page de recrutement et les textes adressés aux collaborateurs. |
| **Nous faisons, nous ne mettons pas en relation**                       | Axion-IA.com est une **entreprise française qui transforme les entreprises** : c'est elle, avec ses collaborateurs et ses équipes, qui **audite, forme, implémente et réalise** la mission. Côté clients et grand public, **jamais** de formulation de plateforme ou d'intermédiaire : pas « mise en relation », « nous vous mettons en relation », « réseau d'indépendants qui présentent », « plateforme de développeurs ». On dit : « nous réalisons », « nos équipes », « nos collaborateurs », « Vous présentez, nous réalisons ». Le rôle du collaborateur qui fait connaître Axion-IA.com se dit « il présente Axion-IA.com à un dirigeant » ; c'est Axion-IA.com qui établit le devis et réalise. Ces mots restent permis dans les textes réglementaires (contrat, accord, avenant, mentions légales), la page de recrutement et les textes adressés aux collaborateurs.                                                                                                                                           |
| **À qui l’on s’adresse**                                                | Les TPE et les PME de tous les métiers, de la personne seule à la PME avec plusieurs services, et les associations, fédérations, groupements, collectivités et administrations, partout en France. On parle à chacun avec ses mots, secteur par secteur.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Qui signe**                                                           | Les articles sont signés Williams Jullin, l’auteur réel. Aucun auteur fictif.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Ce qu’on dit, comment on convainc**                                   | Voir le Guide de conviction v2 (document interne, `axion-plans-prive`, `guide/v2/`), qui prime.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Mots interdits**                                                      | « générée par IA » (jamais, ni sur un texte ni sur une image ; sur la page d’une image de la galerie dont l’origine est prouvée, on écrit « Image créée avec une intelligence artificielle ») · « Aucun gain garanti » · « freelance » · côté clients : « indépendant(e) », « apporteur d'affaires », « mise en relation » · « Grenoble » seul ou en tête dans les textes communs ou à propos d’une autre ville (le mot n’est pas banni : Grenoble se cite parmi les autres villes d’intervention, jamais seule ni en tête ; l’adresse du siège reste dans les mentions légales ; permis aussi dans les pages et contenus sur Grenoble et la page d’un collaborateur de Grenoble ; on fait toujours comprendre « partout en France ») · « sans discussion » · « 5 fois ».                                                                                                                                                                                                                                                  |
| **Jamais dater l'expérience IA**                                        | « Jamais dater l'expérience IA (« depuis 2023 », « since 2023 », « 2023-2025 » dans une bio) : Axion-IA.com est une société établie, pas un freelance. » Aucune ancienneté nouvelle sans source. Décision de Will, 09/12/2026. Verrouillé par `src/content/__tests__/jamais-depuis-2023.spec.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Formules de pression interdites** (challenges, supports d'apporteurs) | « il vous reste », « plus que N », « dernière chance », « ne manquez pas », « dépêchez-vous », compteurs « N sur M », « votre objectif », « vous devez », « obligatoire », classements publiés, point d'exclamation. Liste exacte et à jour : `src/features/apporteurs-reseau/challenge-textes-interdits.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Promesses**                                                           | Toute promesse chiffrée est celle du catalogue, jamais plus. Aucune certification revendiquée avant sa délivrance.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Ton**                                                                 | Direct, concret, chaleureux. Des résultats, pas des concepts. On montre une preuve (chiffre, exemple) plutôt qu'un adjectif.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

### Slogan unique, le même partout (22/12/2026)

Le slogan d'Axion-IA.com existe en deux longueurs, mot pour mot. Court, là où la place manque : **« Nous transformons votre entreprise. L’IA est le moyen. »** Long, là où il y a la place (pied de page, à propos) : **« Des résultats dans vos comptes, pas des promesses d’IA. Nous transformons votre entreprise. L’IA est le moyen. »** Sous le slogan du pied de page, la ligne d'information : « Partout en France, dans vos locaux : toutes nos régions » (le lien mène aux implantations). Une seule source dans le code : `src/lib/marque/slogan.ts` (`SLOGAN_AXION_COURT`, `SLOGAN_AXION_LONG`, leurs traductions `_EN`, `LIGNE_INFO_AXION`), figée mot pour mot par son test. On importe la constante, on ne recopie jamais la phrase. Il remplace « L’IA prépare, vous validez. », « Le partenaire IA de bout en bout des PME », « cabinet IA opérationnel » et « De l’idée à l’impact ». « L’IA prépare, vous validez. » n'est plus un slogan : l'idée (la personne valide, rien ne part sans son accord) reste un fait que l'on écrit dans une phrase.

---

## 3. Logo

- **Le logo officiel contient déjà « .com »** : pilule blanche, pastille rouge-orangé `#F03000`, texte noir. Il ne se redessine jamais.
- **Décision de Will (17/12/2026) : deux logos RECTANGLES, en alternance selon le fond.** Pour les données structurées (JSON-LD `Organization.logo`, `#logo`, publisher), les cartes de partage (`/api/og/*`, système d'images), les e-mails et les PDF des guides : `public/logo-axion-ia-rectangle-clair.png` (texte noir, fonds clairs) et `public/logo-axion-ia-rectangle-sombre.png` (texte blanc et orange, fonds sombres). Pour Google (rognage carré, fond blanc), `public/logo-axion-ia-rectangle-clair-marges.png` (1254 × 1254, même logo clair avec marges) est celui du JSON-LD. **Le logo rond `public/logo-axion-ia.png` n'est plus un logo de marque** (garde : `tests/unit/seo/logo-rectangle-jsonld.spec.ts`). La liste ci-dessous reste valable pour les autres surfaces, à reprendre au fil des refontes.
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
- **Taille** : en-tête du site 44 px de haut (hub) ; 96 px de large au moins à l'écran ; 25 mm de large au moins à l'impression ; 160 px de large au moins dans un e-mail (120 px dans la version légère des e-mails, § 13.2).
- **Zone de protection** : un vide égal à la hauteur de la pastille tout autour.
- **Interdits** : déformer, recolorer, ajouter une ombre, un contour ou un effet, pivoter, poser sur une photo chargée ou sur un aplat d'appoint vif (safran, braise, framboise), découper la pastille, reprendre le `#F03000` comme couleur d'interface.
- **Exception** : au verso des flyers, le logo couleur se pose sur le bandeau du sujet ; sa pilule blanche le protège.
- Le « A » dessiné de certains visuels du Studio est un motif, pas le logo.
- **Couleur du navigateur** (`theme-color`) : encre `#14100e` sur le hub ; le site porte encore `#c24a1b` (point n° 3 du § 21).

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

### 4 bis. Les gris de texte (jetons et contrastes mesurés, 18/12/2026)

Seuls ces gris servent au texte. Ne pas en inventer d'autres (les maquettes de la refonte en employaient deux hors charte, `#5c5249` et `#36302a` : à remplacer).

| Usage                                       | Code      | Jeton                    | Sur ivoire | Sur blanc | Sur sable | Sur mocha | Sur encre |
| ------------------------------------------- | --------- | ------------------------ | ---------- | --------- | --------- | --------- | --------- |
| Texte principal                             | `#1a1815` | `--color-fg`             | 16,69:1    | 17,72:1   | 14,66:1   |           |           |
| Texte secondaire                            | `#524b41` | `--color-fg-soft`        | 8,10:1     | 8,60:1    | 7,12:1    |           |           |
| Texte tertiaire, légendes                   | `#5a4f44` | `--color-fg-muted`       | 7,50:1     | 7,96:1    | 6,59:1    |           |           |
| Texte clair sur sombre                      | `#f7f3ea` | `--color-mocha-fg`       |            |           |           | 13,70:1   | 17,08:1   |
| Texte secondaire sur sombre (14 px et plus) | `#b5aa9c` | `--color-mocha-fg-muted` |            |           |           | 6,64:1    | 8,28:1    |

Règle : tout texte courant atteint 4,5:1 au moins ; un texte de 24 px et plus peut descendre à 3:1, jamais en dessous.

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

Jetons sourds hérités, valides mais **à ne plus choisir pour une page neuve** : prune sourde `--color-plum` `#7c4a63` ; sauge `--color-sage` `#5e6c54` (gardée par décision du 08/11/2026).

### 5.2 bis Grenat et rouge vif : flyers « problèmes » seulement (décision de Will, 01/01/2027)

| Couleur       | Valeur    | Usage                                                                                                                                                        |
| ------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Grenat**    | `#85111f` | **uniquement** les imprimés et images de la famille « problèmes » (§ 13.12), en fondu dans le mocha ou l'encre, jamais en aplat                              |
| **Rouge vif** | `#d0112b` | le problème lui-même, en petite touche, **au recto seulement** des supports « problèmes » ; jamais en aplat, jamais sur la solution, une offre ou un contact |

Ni l'un ni l'autre ne va sur le site, les e-mails, les documents ni la famille « offres » (§ 13.11).

### 5.3 Couleurs de rôle (carte et tuiles du hub)

Toujours **avec une forme et un libellé** (WCAG 1.4.1), jamais seules.

| Rôle                  | Couleur                 | Forme    | Blanc dessus |
| --------------------- | ----------------------- | -------- | ------------ |
| Spécialistes          | prune de rôle `#7a2c96` | carré    | 7,99:1       |
| Développement         | sapin `#14704e`         | triangle | 6,07:1       |
| Présente Axion-IA.com | ocre de rôle `#9a5a00`  | losange  | 5,47:1       |
| Partenaires           | noir chaud `#2a2520`    | hexagone | 15,2:1       |

Le rôle ne colore **jamais** le fond d'une carte de personne : il colore la pastille, le point sur la carte et la tuile de groupe.

### 5.3 bis Jetons de la fiche collaborateur v4 (décision de Will, 08/12/2026)

Maquettes v4 validées le 05/12/2026 ; décision de Will du 08/12/2026. Décor de la carte des membres et fiche ouverte d'un point de carte. Le texte est toujours posé en `--color-fg` (`#1a1815`) ou `--color-ink` (`#14100e`) dessus, jamais en blanc ni en couleur de marque.

| Jeton                          | Code      | Usage                                     | `#1a1815` dessus | `#14100e` dessus |
| ------------------------------ | --------- | ----------------------------------------- | ---------------- | ---------------- |
| `--color-carte-creme`          | `#fff4dc` | fond de la fiche ouverte d'un point       | **16,22:1**      | **17,32:1**      |
| `--color-role-carte-formateur` | `#ff4d5e` | losange « formateur » (décor, avec forme) | **5,46:1**       | **5,83:1**       |
| `--color-role-carte-equipe`    | `#e6b52e` | étoile « équipe » (décor, avec forme)     | **9,29:1**       | **9,92:1**       |

Les deux couleurs de rôle restent des décors : forme et libellé les accompagnent (WCAG 1.4.1).

**Parcours de rendez-vous v2027 (19/12/2026).** Les seize jetons `--color-rdv-*` de `globals.css` (mocha discret, trait, erreur, validation, brique vive et pâle, halo, inactif, texte indicatif, champ actif, mocha chaud et brique) reprennent à l'identique les valeurs que la feuille `appel.css` portait en dur ; aucun rendu ne change. Le test de la page interdit tout hex et tout `rgb()`/`rgba()` dans cette feuille.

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
- flyers « problèmes » seulement (§ 13.12) : ivoire `#faf8f3` sur grenat `#85111f` **9,43** ; jaune `#ffd27a` sur grenat **7,03** ; rouge vif `#d0112b` sur ivoire 5,21 ; **rouge vif sur grenat interdit** (1,81).

**En une phrase** : les couleurs **sombres** portent du texte clair et s'écrivent sur ivoire ou sable ; les couleurs **claires** (corail, or, anis, safran, braise, versions claires) portent du texte `#1a1815` et s'écrivent sur mocha ou encre, **jamais en texte sur ivoire**. L'ocre `#b06a12` ne passe 4,5:1 nulle part : icônes et grands titres seulement ; en texte, `#7d4a0a`.

### 5.5 La palette du fondateur (page de Williams Jullin seulement)

Décision de la direction du 07/12/2026 (cahier D § 7), maquette v8 validée le 08/12/2026. **Une seule page** la porte : `/fr/equipe/williams` (gabarit FONDATEUR). Aucune autre page ne la prend, et elle ne se mélange pas aux familles « elle » / « lui » du § 5.1 ni au vert sauge.

| Couleur        | Code      | Jeton                                    | Usage                                                      |
| -------------- | --------- | ---------------------------------------- | ---------------------------------------------------------- |
| Terracotta     | `#9a3412` | `--color-pep-fondateur-terracotta`       | boutons, liens sur clair, filets de carte, aplat « offre » |
| Terracotta fon | `#7c2a0e` | `--color-pep-fondateur-terracotta-fonce` | survol du bouton                                           |
| Doré           | `#c9a227` | `--color-pep-fondateur-or`               | liens, chiffres, pastilles et macaron **sur nuit**         |
| Nuit           | `#1c1917` | `--color-pep-fondateur-nuit`             | héros, méthode, fondateur, contact                         |

Fonds clairs : ivoire du socle `--color-bg`. Contrastes mesurés : doré sur nuit **7,23:1** ; terracotta sur ivoire **6,88:1** ; blanc sur terracotta **7,31:1** ; ivoire chaud `#fff7ed` sur terracotta 6,88:1. **Interdits** : doré en texte sur ivoire (2,28:1 ✗) ; doré en texte sur terracotta (3,02:1, filet et bordure seulement).

#### Échelle typographique du fondateur et de « Rejoindre » (décision de Will, 08/12/2026)

S'applique aux pages `/fr/equipe/williams` et « Rejoindre l'équipe » (jetons `--fs-*` de `echelle.ts`) : corps **18 à 20 px** (`clamp(1.125rem, 1.05rem + 0.3vw, 1.25rem)`) ; H1 **36 à 56 px** ; H2 **26 à 36 px** ; H3 **22 px** ; boutons de **48 px** de haut au moins, texte **18 px** ; interligne **1,6** ; ligne de **68 caractères** au plus. Le petit corps (16 px) ne sert qu'aux appuis : fil d'Ariane, dates, légendes, pastilles. Le contenu courant (listes, fonctions, liens de section) reste au corps.

---

### 5.5 Jetons du hub (maquette validée du 08/12/2026)

La maquette du hub (`final/maquette-hub.html`) emploie des teintes qui ne sont pas dans le socle. Elles vivent dans `src/app/globals.css` sous le nom `--color-hm-*` (« hm » = hub maquette), **sans aucun hex dans la feuille du hub**. Tout nouveau jeton s'ajoute ici d'abord (§ 17). Le bleu en est absent.

**Règle de texte** : la plupart servent de **décor** (aplats, dégradés) et ne portent jamais de texte. Cinq servent de **couleur de texte**, et seulement sur le fond indiqué : `ivoire-doux`, `corail-clair`, `peche-claire`, `sable-clair` (fond sombre : mocha `#2a2520`, `carte-region`) et `vert-lien` (fond clair).

| Jeton                      | Valeur    | Usage                                                                                                                | Nature                       |
| -------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `--color-hm-braise-vive`   | `#e2491a` | fin du dégradé du soleil (arrière-plan) et de la pastille d'angle                                                    | décor                        |
| `--color-hm-brique-pale`   | `#f9c4a8` | début du dégradé d'une tuile de rôle claire                                                                          | décor                        |
| `--color-hm-carte-bas`     | `#241f1b` | bas du fond sombre de la carte de France                                                                             | décor                        |
| `--color-hm-carte-haut`    | `#3b312a` | centre éclairé du fond sombre de la carte de France                                                                  | décor                        |
| `--color-hm-carte-region`  | `#352e28` | fond de la liste par région (sur mocha)                                                                              | décor                        |
| `--color-hm-corail-clair`  | `#ffb08f` | liens de la liste par région, sur `carte-region` (≈ 7,5:1)                                                           | texte, fond sombre seulement |
| `--color-hm-peche-chaude`  | `#f5b08f` | début du dégradé du galet chaud (variante douce)                                                                     | décor                        |
| `--color-hm-france-bas`    | `#f7cfb4` | bas du dégradé de la silhouette de la France                                                                         | décor                        |
| `--color-hm-france-haut`   | `#fffdf8` | haut du dégradé de la silhouette de la France                                                                        | décor                        |
| `--color-hm-france-milieu` | `#fdeadb` | milieu du dégradé de la silhouette de la France                                                                      | décor                        |
| `--color-hm-ivoire-doux`   | `#e6dfd2` | texte courant et règle de la maquette, sur mocha ou carte sombre                                                     | texte, fond sombre seulement |
| `--color-hm-jaune-pale`    | `#fff0bd` | début du dégradé de la tuile safran                                                                                  | décor                        |
| `--color-hm-mocha-clair`   | `#4a4038` | haut des arches « mocha » de la mosaïque ; fond du sujet « Audit » sur les imprimés (texte blanc 10,09:1, § 13.11.3) | décor                        |
| `--color-hm-mocha-tuile`   | `#3a322b` | début du dégradé des tuiles sombres                                                                                  | décor                        |
| `--color-hm-ocre-brun`     | `#744300` | milieu du dégradé des arches ocre                                                                                    | décor                        |
| `--color-hm-ocre-fonce`    | `#8a5000` | début du dégradé des arches ocre                                                                                     | décor                        |
| `--color-hm-ocre-nuit`     | `#4f2e00` | fin du dégradé des arches ocre                                                                                       | décor                        |
| `--color-hm-ocre-sombre`   | `#33220a` | début du dégradé de la tuile ocre sombre                                                                             | décor                        |
| `--color-hm-orange-pale`   | `#ffe2c2` | début du dégradé des galets orange                                                                                   | décor                        |
| `--color-hm-orange-vif`    | `#ff7a1a` | fin du dégradé des galets orange ; accent `--ma-vif`                                                                 | décor                        |
| `--color-hm-peche-claire`  | `#ffe3c9` | intitulé de fonction des cartes de direction, sur mocha                                                              | texte, fond sombre seulement |
| `--color-hm-rose-pale`     | `#ffd3de` | début du dégradé de la tuile framboise                                                                               | décor                        |
| `--color-hm-sable-clair`   | `#d8cfc0` | valeur secondaire de la liste par région, sur mocha                                                                  | texte, fond sombre seulement |
| `--color-hm-vert-lien`     | `#0d5538` | texte des liens de la tuile « développement », sur fond clair                                                        | texte, fond clair seulement  |
| `--color-hm-vert-nuit`     | `#0a3f2c` | fin du dégradé des arches vertes                                                                                     | décor                        |
| `--color-hm-vert-profond`  | `#0f5c40` | milieu du dégradé des arches vertes                                                                                  | décor                        |
| `--color-hm-vert-sombre`   | `#0f2a20` | début du dégradé de la tuile verte sombre                                                                            | décor                        |
| `--color-hm-violet-nuit`   | `#4e1a62` | fin du dégradé des arches violettes                                                                                  | décor                        |
| `--color-hm-violet-sombre` | `#2b1433` | début du dégradé de la tuile violette sombre                                                                         | décor                        |
| `--color-hm-violet-vif`    | `#9a3bbd` | début du dégradé des arches violettes                                                                                | décor                        |

**Teintes de dessin des flyers** : les peaux, ombres et lumières des personnages (§ 13.11.5) et le halo vert `#1c6e42` du pied (§ 13.11.6) ne servent que là. Une autre teinte presque pareille se ramène à celles du § 13.11.5 quand un flyer est repris.

## 6. Règles d'usage et proportions

- **Proportion par page** : 60 % de fonds du socle ; 25 % d'orange brique et de texte ; **15 % de couleurs d'appoint au plus**, avec **deux aplats de section d'appoint au plus**. **Flyers et affiches (§ 13.11)** : la couleur du sujet peut aller jusqu'à 40 % de la page ; l'ivoire et le socle gardent la moitié au moins. **Flyers « problèmes » (§ 13.12)** : ces parts ne s'appliquent pas à la tête sombre du recto (mocha à motifs fondu vers le grenat), où du texte de moins de 24 px est permis, au contraste mesuré au pire point.
- **Orange brique visible sur chaque écran** : bouton, chiffre, souligné, mot d'accent ou lien.
- **Une page de personne porte une seule famille** (`data-palette="elle|lui"` sur `<html>`).
- **Une page neutre** (hub, service, article, contact) ne porte aucune famille, ou jamais deux dans le même écran. Elle prend les touches du § 5.2. Exception : sur les flyers et affiches, prune, or, vert et anis désignent un **sujet** et non une personne (§ 13.11.3).
- **Ne vont JAMAIS aux couleurs d'appoint** : le logo ; le bouton principal (orange brique, texte blanc ; ivoire à texte brique foncé sur un aplat brique ; encre sur safran) ; les liens courants ; le texte courant ; le fond entier d'un héros de page de personne.
- **Vont aux couleurs d'appoint** : halos, soleils, cachets, étiquettes, cartes et tuiles, bandeaux, pastilles, icônes, illustrations, avis, une ou deux sections en aplat, graphiques.
- **Rythme d'une page longue** : héros, ivoire, mocha ou encre, ivoire, sable, aplat d'appoint, ivoire, mocha, pêche, aplat d'appoint, sable, mocha, ivoire, appel final en mocha ou dégradé vedette. **Hub** : héros ivoire + aplat brique, carte sur encre, personnes sur ivoire, « Qui dirige » sur aplat brique, tuiles sur ivoire, méthode sur mocha, « Rejoindre » sur ivoire, pied mocha.
- **Jamais de texte sur une transparence ou un halo** sans mesure au pire point ; pas de texte de moins de 24 px sur un halo.
- **Sombre ou clair** : le sombre sert aux écrans courts et forts (un chiffre, une devise, une carte) ; le clair sert à tout ce qui se lit.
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

- **Mot d'accent (correction de la v1.0)** : la maquette du hub met **un mot de chaque H1 et H2 en Fraunces italique de couleur** (« L'_équipe_ », « Vos _questions_ »). C'est la référence : la v1.0, tirée des pages v4, disait l'inverse. Un mot par titre au plus, jamais dans le corps ni dans un bouton. Flyers et affiches : la dernière ligne du titre, entière (§ 13.11.2). Le mot en couleur sans italique (`em`, corail sur sombre) reste permis dans le texte courant.
- **Imprimés** : le mot d'accent en Fraunces italique se compose en graisse 500, sans réglage `opsz` ni `SOFT`.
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
- **Maximum** : 1 mot par titre. Flyers et affiches : la dernière ligne du titre, entière (§ 13.11.2). Au recto des flyers « problèmes » seulement, le rouge vif `#d0112b` sur une étiquette ivoire (§ 13.12).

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

- **Usage** : un chiffre clé ou une promesse de 6 mots au plus, dans un disque incliné posé à cheval sur un bord. Quatre variantes : safran à double liseré (−11°), safran à pointillé intérieur (+9°, se redresse à −4° au survol), framboise à liseré ivoire (+12°) ; safran dentelé, texte à +5°, 7 mots au plus : flyers et affiches seulement (§ 13.11.4).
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
- **Exception imprimée** : sur les flyers « problèmes » (§ 13.12), les deux lueurs sont grenat et portent du texte plus petit, au contraste mesuré au pire point.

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

- **Usage** : fond d'une carte ou d'un schéma sur sombre (points ivoire tous les 22 px sur dégradé mocha) ; cadre en pointillés pour un encart (« à venir ») ; sur clair, séparateur en pointillés de 3 px.
- **Maximum** : 1 trame par écran.
- **Exception imprimée** : sur les flyers « problèmes » (§ 13.12), la trame est fine et serrée (points de 0,6 mm tous les 1,6 mm), comme sur les héros des pages apporteurs.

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
- **2 éléments inclinés au plus par écran**, angles entre −11° et +12° ; une composition D6 compte pour un, les trois avis à ruban de B8 aussi. Jamais de texte courant incliné : seuls titres, cachets, pilules et cartes d'appel le sont.
- **Un seul souligné par écran** (D1 ou D2).
- **Liseré ivoire** (3 à 6 px) autour de tout élément posé sur un autre (arches, cachets, formes) : c'est lui qui donne l'effet « découpé ».
- Sur **téléphone**, on retire d'abord les décors (pilules secondaires, halos), jamais le texte utile ni les boutons.
- **Console, documents administratifs, e-mails** : aucun de ces détails, sauf D3 (titres de PDF) et D18 (frises).

---

## 8 bis. Blocs visuels

> Des pages qu'on **regarde**, presque sans paragraphes. Les détails du § 8 décorent ; les **blocs** portent l'information.

Un bloc est une section entière d'une page : il remplace un type de texte (une procédure, un argument, une liste, une preuve) par une forme qu'on comprend d'un coup d'œil. Pour chaque bloc : un aperçu (`apercus/bNN.webp`), le code HTML et CSS à copier (jetons du § 15, **zéro JavaScript**), ce qu'il remplace, son contenu maximal, ses fonds, sa version téléphone et son accessibilité. La page `docs/charte/charte-axion-ia-com.html` les rend tous en vrai, avec une variante de fond, sans débordement à 360 px.

- **Existe** : bloc extrait tel quel d'une maquette de référence (hub, contact, pages de personne v4). **[À VALIDER]** : bloc dessiné dans le même style, sans modèle dans les maquettes.
- **Une section = un bloc.** Deux petits blocs peuvent partager un écran (B2 sous B1 ; B20 avant le pied). Toute section qui n'est pas un bloc est une **exception justifiée**, écrite en commentaire dans le code de la page (`<!-- exception charte : … -->`).
- **Un bloc ne se répète pas** sur une page, sauf B4, B12 et B16 (deux fois au plus, sur des fonds différents). B1, B15 et B19 : une fois par page.
- Les détails du § 8 utilisés par un bloc comptent dans les maximums du § 8.23. Les rayons sont ceux du § 9.
- Contrastes : tous les textes des 20 blocs et de leurs variantes ont été mesurés sur la page visuelle (Chromium, 360 et 1440 px), contre la couleur réelle du fond, et contre chaque teinte d'un dégradé : aucun couple sous les seuils du § 5.4. (Seul faux positif du script : le chiffre encre posé sur le galet safran de B4, mesuré contre la carte au lieu du galet ; encre sur safran = 10,32:1.)

### Le socle commun des blocs

Chaque bloc est une `<section class="bloc …">` (ou un `<aside>`), avec une classe de fond. Les couleurs du bloc passent par des variables `--b-*` : changer de fond change tout le bloc d'un coup, dans les couples du § 5.4.

| Classe     | Fond                    | Texte                  | Accent (titres)             | Chiffres         | Contraste du texte |
| ---------- | ----------------------- | ---------------------- | --------------------------- | ---------------- | ------------------ |
| (aucune)   | ivoire `#faf8f3`        | `#1a1815`              | brique `#b23f16`            | brique           | 16,69              |
| `f-sable`  | sable `#f0e9da`         | `#1a1815`              | brique                      | brique           | 14,66              |
| `f-peche`  | pêche `#f5e3d8`         | `#1a1815`              | brique foncé `#8c3010`      | brique foncé     | 14,22              |
| `f-mocha`  | mocha `#2a2520`         | ivoire chaud `#f7f3ea` | corail `#eb8560`            | safran `#ffb000` | 13,70              |
| `f-encre`  | encre `#14100e`         | ivoire chaud           | corail                      | safran           | 17,08              |
| `f-aplat`  | dégradé brique (§ 9)    | blanc                  | jaune clair (24 px et plus) | blanc            | 4,90 au pire point |
| `f-safran` | safran (cartes d'appel) | encre `#14100e`        | brique foncé (titres)       | encre            | 10,32              |

Sur mocha, encre et aplat, le bouton principal devient ivoire chaud à texte brique foncé (7,45:1) ; sur safran, il devient encre. Texte secondaire sur mocha : `#b5aa9c` (6,64:1).

```css
/* Socle commun : chaque bloc est une <section class="bloc f-…">. Les variables --b-* suivent le fond. */
.bloc {
  --b-fond: var(--color-bg);
  --b-txt: var(--color-fg);
  --b-txt2: var(--color-fg-soft);
  --b-acc: var(--color-terracotta);
  --b-num: var(--color-terracotta);
  --b-carte: var(--color-paper);
  --b-carte-txt: var(--color-fg);
  --b-ligne: var(--color-sand-deep);
  --grad-vedette: linear-gradient(
    135deg,
    var(--color-terracotta-deep),
    var(--color-terracotta) 60%,
    #c24a1b
  );
  --grad-aplat: linear-gradient(
    160deg,
    var(--color-terracotta-deep),
    var(--color-terracotta) 55%,
    #c24a1b
  );
  position: relative;
  isolation: isolate;
  overflow-x: clip;
  background: var(--b-fond);
  color: var(--b-txt);
  padding-block: clamp(2.5rem, 2rem + 5.5vw, 7rem);
}
.bloc h2 {
  font-size: clamp(1.85rem, 1rem + 4vw, 4.5rem);
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.035em;
  max-width: 16ch;
  text-wrap: balance;
}
.bloc .accent {
  color: var(--b-acc);
}
.bloc .chap {
  margin-top: 1rem;
  max-width: 46ch;
  font-size: clamp(1.0625rem, 1rem + 0.35vw, 1.3rem);
  line-height: 1.45;
}
.f-sable {
  --b-fond: var(--color-sand);
}
.f-peche {
  --b-fond: var(--color-terracotta-soft);
  --b-acc: var(--color-terracotta-deep);
  --b-num: var(--color-terracotta-deep);
}
.f-mocha,
.f-encre {
  --b-fond: var(--color-mocha);
  --b-txt: var(--color-mocha-fg);
  --b-txt2: var(--color-mocha-fg-muted);
  --b-acc: var(--color-terracotta-on-mocha);
  --b-num: var(--color-pep-safran);
  --b-carte: var(--color-mocha-soft);
  --b-carte-txt: var(--color-mocha-fg);
  --b-ligne: rgb(247 243 234 / 0.18);
}
.f-encre {
  --b-fond: var(--color-ink);
}
.f-aplat {
  --b-fond: var(--grad-aplat);
  --b-txt: var(--color-paper);
  --b-txt2: var(--color-paper);
  --b-acc: var(--color-pep-jaune-clair); /* 24 px et plus seulement */
  --b-num: var(--color-paper);
  --b-ligne: rgb(255 255 255 / 0.35);
}
.f-safran {
  --b-fond: var(--color-pep-safran);
  --b-txt: var(--color-ink);
  --b-txt2: var(--color-ink);
  --b-acc: var(--color-terracotta-deep); /* titres seulement (4,50:1) */
  --b-num: var(--color-ink);
}
/* Boutons du § 9 sur fond sombre, aplat brique ou safran */
:is(.f-mocha, .f-encre, .f-aplat) .btn-p {
  background: var(--color-mocha-fg);
  color: var(--color-terracotta-deep);
}
:is(.f-mocha, .f-encre, .f-aplat) .btn-s {
  border-color: currentColor;
  color: inherit;
}
.f-safran .btn-p {
  background: var(--color-ink);
  color: var(--color-paper);
}
.btns {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
@media (max-width: 599px) {
  .btns .btn {
    width: 100%;
  }
}
```

### B1. Héros à aplat débordant · existe : hub, héros

![B1. Héros à aplat débordant](apercus/b01.webp)

- **Remplace** : le héros blanc à titre et trois paragraphes ; la « présentation » de 120 mots en tête de page.
- **Contenu maximal** : H1 de 6 mots au plus (2 lignes à 360 px) ; sous-titre de 15 mots au plus ; B2 dessous (4 pastilles + réponse de 40 mots) ; 2 boutons ; 1 cachet de 6 mots au plus dans le visuel.
- **Fonds** : ivoire seulement (le visuel porte l’aplat brique) : c’est le héros par défaut, sur l’accueil comme sur toute page de service. **Exception** : le héros sur fond sombre (mocha à halos, D14, même grille, visuel sur carte sable) est réservé aux pages d’atterrissage de campagne ; jamais l’accueil, jamais une page de service.
- **Téléphone** : sous 900 px, le visuel passe sous le texte et l’aplat devient une carte de 32 px de rayon ; les formes flottantes restent, les halos s’effacent d’abord. Le nom « Axion-IA.com » (12 signes insécables) déborde à 360 px au corps du H1 : il va dans le sous-titre.
- **Accessibilité** : H1 unique ; arches, soleil et formes en `aria-hidden` ; le cachet est du texte lisible (safran, encre dessus, 10,3:1) ; boutons de 56 px.

```html
<section class="bloc b1" aria-labelledby="b1-t">
  <div class="w b1-g">
    <div class="b1-txt">
      <h1 id="b1-t">L’<span class="accent sou">équipe</span> près de chez vous</h1>
      <p class="b1-sous">Formation, intégration et coaching IA pour les entreprises.</p>
      <!-- B2 ici : pastilles de services + réponse courte -->
      <div class="btns">
        <a class="btn btn-p" href="#carte"
          >Trouver un collaborateur
          <svg viewBox="0 0 20 20" aria-hidden="true"><use href="#fleche" /></svg
        ></a>
        <a class="btn btn-s" href="/fr/appel">Réserver un appel</a>
      </div>
    </div>
    <div class="b1-vis">
      <div class="mosa">
        <span class="soleil2" aria-hidden="true"></span>
        <div class="ar ar-f a1" aria-hidden="true">
          <svg class="sil" viewBox="0 0 200 250" preserveAspectRatio="xMidYMax slice">
            <use href="#f2" />
          </svg>
        </div>
        <div class="ar ar-m a2" aria-hidden="true">
          <svg class="sil" viewBox="0 0 200 250" preserveAspectRatio="xMidYMax slice">
            <use href="#m1" />
          </svg>
        </div>
        <div class="ar ar-s a3" aria-hidden="true">
          <svg class="sil" viewBox="0 0 200 250" preserveAspectRatio="xMidYMax slice">
            <use href="#f3" />
          </svg>
        </div>
        <div class="ar ar-t a4" aria-hidden="true">
          <svg class="sil" viewBox="0 0 200 250" preserveAspectRatio="xMidYMax slice">
            <use href="#m2" />
          </svg>
        </div>
        <span class="fm fm1" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><use href="#m-spec" /></svg
        ></span>
        <span class="fm fm2" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><use href="#m-dev" /></svg
        ></span>
        <span class="fm fm3" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><use href="#m-rel" /></svg
        ></span>
        <span class="fm fm4" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><use href="#m-part" /></svg
        ></span>
        <p class="stk">
          <span><b>12</b>collaborateurs<br />· 11 villes</span>
        </p>
      </div>
    </div>
  </div>
</section>
```

```css
/* + recettes D5 (arches), D6 (mosaïque), D8 (formes), D10 (cachet), D13 (soleil) */
.b1 {
  --hb: clamp(2.5rem, 5vw, 5rem);
  overflow: clip;
  padding-block: 0.75rem var(--hb);
}
.b1::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -2;
  background:
    radial-gradient(800px 480px at 10% 0, rgb(255 176 0 / 0.16), transparent 62%),
    radial-gradient(600px 420px at 0 105%, rgb(255 79 123 / 0.1), transparent 62%);
}
.b1-g {
  display: grid;
  gap: 1.75rem;
}
.b1-txt {
  min-width: 0;
}
.b1 h1 {
  font-weight: 800;
  letter-spacing: -0.055em;
  line-height: 0.96;
  font-size: clamp(3rem, 0.6rem + 14.5vw, 6.5rem);
  overflow-wrap: break-word;
}
.b1 h1 .accent {
  letter-spacing: -0.03em;
  font-size: 1.02em;
}
.b1-sous {
  margin-top: 1.1rem;
  max-width: 20ch;
  font-size: clamp(1.3rem, 1rem + 1.4vw, 2rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.12;
  text-wrap: balance;
}
.b1 .btns {
  margin-top: 1.5rem;
}
.b1-vis {
  position: relative;
  min-width: 0;
  border-radius: 32px;
  background: var(--grad-aplat);
  padding: 1.25rem 1rem 1.5rem;
  overflow: hidden;
}
.b1 .mosa {
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
}
.b1 .stk {
  font-size: clamp(0.6875rem, 2.4vw, 0.95rem);
}
@media (min-width: 900px) {
  .b1 {
    --ext: max(var(--gut), calc((100vw - 1320px) / 2 + var(--gut)));
  }
  .b1-g {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
    gap: 2rem;
    align-items: center;
    padding-top: 1.25rem;
  }
  .b1 h1 {
    font-size: min(8.4vw, 7.25rem);
  }
  .b1-vis {
    background: none;
    padding: 0;
    overflow: visible;
    border-radius: 0;
    align-self: stretch;
    display: grid;
    align-items: center;
  }
  .b1-vis::before {
    content: "";
    position: absolute;
    z-index: -1;
    top: -400px;
    bottom: calc(-1 * var(--hb));
    left: 14%;
    right: calc(-1 * var(--ext));
    background: var(--grad-aplat);
    border-bottom-left-radius: 56px;
  }
  .b1 .mosa {
    max-width: none;
  }
}
```

### B2. Réponse courte + pastilles · existe : hub, héros

![B2. Réponse courte + pastilles](apercus/b02.webp)

- **Remplace** : le paragraphe d’introduction et la liste de services en texte ; c’est aussi la réponse que lisent Google et les IA (V9).
- **Contenu maximal** : 4 pastilles au plus, 1 à 2 mots chacune, une icône du § 11 ; réponse de 40 mots environ (60 au plus), 52 caractères de large, 6 lignes au plus sur téléphone.
- **Fonds** : ivoire ou sable (pastilles pêche, texte brique foncé) ; mocha, encre ou aplat brique : pastilles ivoire chaud. La réponse n’est jamais encadrée ni posée sur un aplat d’appoint.
- **Téléphone** : les pastilles passent à la ligne, 48 px de haut ; sous 400 px, le hub les remonte au-dessus de la réponse.
- **Accessibilité** : liste nommée (`aria-label`) ; icônes `aria-hidden` ; cible de 48 px ; `data-answer` sur la réponse (repère des IA).

```html
<div class="bloc b2">
  <div class="w">
    <ul class="b2-pas" aria-label="Nos services">
      <li>
        <a href="/fr/journee-ia"
          ><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-jour" /></svg
          >Journée IA</a
        >
      </li>
      <li>
        <a href="/fr/formations"
          ><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-form" /></svg
          >Formation</a
        >
      </li>
      <li>
        <a href="/fr/implementation"
          ><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-integ" /></svg
          >Intégration</a
        >
      </li>
      <li>
        <a href="/fr/un-a-un"
          ><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-coach" /></svg
          >Coaching</a
        >
      </li>
    </ul>
    <p class="reponse" data-answer>
      <span class="nw">Axion-IA.com</span> est une entreprise française. Ses collaborateurs aident
      les entreprises à passer à l’IA partout en France : l’équipe d’Axion-IA.com suit votre
      dossier, du premier échange à la mise en place.
    </p>
  </div>
</div>
```

```css
.b2 {
  padding-block: 1.5rem;
}
.b2-pas {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.b2-pas a {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 48px;
  padding: 0 1.1rem 0 0.85rem;
  border-radius: 999px;
  background: var(--color-terracotta-soft);
  color: var(--color-terracotta-deep);
  font-weight: 800;
  text-decoration: none;
  transition:
    background-color 0.2s,
    color 0.2s;
}
.b2-pas a:hover {
  background: var(--color-terracotta);
  color: var(--color-paper);
}
.b2-pas .ico {
  width: 22px;
  height: 22px;
  fill: none;
}
:is(.f-mocha, .f-encre, .f-aplat) .b2-pas a {
  background: var(--color-mocha-fg);
}
.reponse {
  margin-top: 1.25rem;
  max-width: 52ch;
  font-size: clamp(1.0625rem, 1rem + 0.3vw, 1.25rem);
  line-height: 1.5;
}
```

### B3. Chiffres clés (1, 3 ou 4) · existe : pages de personne v4, « Camille en chiffres » ; cachet du hub pour un chiffre seul

![B3. Chiffres clés (1, 3 ou 4)](apercus/b03.webp)

- **Remplace** : un chiffre noyé dans une phrase (« depuis douze ans, elle… ») ; une liste de résultats.
- **Contenu maximal** : 1, 3 ou 4 chiffres (jamais 2 : prendre B5) ; chiffre de 4 signes au plus ; libellé de 3 à 6 mots ; une source vérifiable par chiffre, écrite sous la grille.
- **Fonds** : ivoire, sable ou encre ; les tuiles gardent leurs couleurs (safran, pêche, brique). Sur aplat brique, tuiles blanches seulement.
- **Téléphone** : 2 colonnes, la première tuile en pleine largeur ; chiffres de 4,5 rem ; dès 900 px, 3 colonnes (ou 4 avec `.b3-q`).
- **Accessibilité** : liste de définitions : `dt` = libellé, `dd` = chiffre, lus dans l’ordre « libellé, chiffre » ; unités écrites en clair ; contrastes 10,3 (safran), 14,2 (pêche), 5,81 (brique).

```html
<section class="bloc b3" aria-labelledby="b3-t">
  <div class="w">
    <h2 id="b3-t">En <span class="accent">chiffres</span></h2>
    <dl class="b3-g">
      <div class="b3-n b3-1">
        <dt>collaborateurs dans le réseau</dt>
        <dd>12</dd>
      </div>
      <div class="b3-n b3-2">
        <dt>villes, de Lille à La Réunion</dt>
        <dd>11</dd>
      </div>
      <div class="b3-n b3-3">
        <dt>pour un premier appel gratuit</dt>
        <dd>45<small>min</small></dd>
      </div>
    </dl>
    <p class="b3-src">Chiffres d’exemple. En production : une source par chiffre.</p>
  </div>
</section>
```

```css
.b3-g {
  display: grid;
  gap: 12px;
  margin: clamp(1.5rem, 3vw, 2.5rem) 0 0;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.b3-n {
  display: flex;
  flex-direction: column-reverse;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 12rem;
  padding: 26px 16px;
  border-radius: 28px;
  text-align: center;
}
.b3-n dt {
  font-size: 0.9375rem;
  font-weight: 700;
  line-height: 1.3;
  max-width: 24ch;
}
.b3-n dd {
  margin: 0;
  font-size: clamp(4.5rem, 2.5rem + 9vw, 10rem);
  font-weight: 800;
  line-height: 0.82;
  letter-spacing: -0.06em;
  font-variant-numeric: lining-nums;
}
.b3-n small {
  margin-left: 0.15em;
  font-size: 0.26em;
  letter-spacing: 0;
}
.b3-1 {
  grid-column: 1 / -1;
  background: var(--color-pep-safran);
  color: var(--color-ink);
}
.b3-2 {
  background: var(--color-terracotta-soft);
  color: var(--color-fg);
}
.b3-3 {
  background: var(--color-terracotta);
  color: var(--color-paper);
}
.b3-src {
  margin-top: 1rem;
  font-size: 0.9375rem;
}
@media (min-width: 900px) {
  .b3-g {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px;
  }
  .b3-1 {
    grid-column: auto;
  }
  .b3-n {
    min-height: 280px;
    padding: 36px 28px;
  }
  .b3-g.b3-q {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .b3-q dd {
    font-size: clamp(4rem, 1rem + 5vw, 7rem);
  }
}
/* Un seul chiffre : une tuile pleine largeur, ou le cachet D10 posé sur un visuel. */
```

### B4. Étapes numérotées · existe : contact, « Ce qui se passe ensuite » (galets) ; hub, « Rejoindre » (disques)

![B4. Étapes numérotées](apercus/b04.webp)

- **Remplace** : une procédure racontée en paragraphe (« d’abord…, puis…, enfin… »).
- **Contenu maximal** : 3 à 5 étapes (D18 : 5 au plus) ; titre d’étape de 6 mots au plus ; une phrase de 15 mots au plus.
- **Fonds** : sable, ivoire, pêche ou mocha (cartes mocha doux) ; sur safran, disques encre à chiffre safran (hub).
- **Téléphone** : une étape par ligne, galet à gauche ; dès 900 px, une colonne par étape (`--n` = nombre d’étapes).
- **Accessibilité** : vraie liste ordonnée `<ol>` : l’ordre est lu sans les chiffres, donc les galets sont `aria-hidden`.

```html
<section class="bloc b4 f-sable" aria-labelledby="b4-t">
  <div class="w">
    <h2 id="b4-t">Comment ça se <span class="accent">passe</span></h2>
    <ol class="b4-l" style="--n: 3">
      <li>
        <span class="b4-num" aria-hidden="true"
          ><svg viewBox="0 0 76 76"><use href="#blob" /></svg><b>1</b></span
        >
        <div>
          <h3>Vous écrivez</h3>
          <p>Votre message arrive à <span class="nw">Axion-IA.com</span>.</p>
        </div>
      </li>
      <li>
        <span class="b4-num" aria-hidden="true"
          ><svg viewBox="0 0 76 76"><use href="#blob" /></svg><b>2</b></span
        >
        <div>
          <h3>On vous répond</h3>
          <p>Le collaborateur de votre ville en est informé.</p>
        </div>
      </li>
      <li>
        <span class="b4-num" aria-hidden="true"
          ><svg viewBox="0 0 76 76"><use href="#blob" /></svg><b>3</b></span
        >
        <div>
          <h3>On en parle</h3>
          <p>Un échange gratuit, en visio ou par téléphone, si vous le souhaitez.</p>
        </div>
      </li>
    </ol>
  </div>
</section>
```

```css
/* galet : symbole #blob de D18 */
.b4-l {
  list-style: none;
  margin: clamp(1.5rem, 3vw, 2.5rem) 0 0;
  padding: 0;
  display: grid;
  gap: 12px;
}
.b4-l li {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  gap: 1rem;
  align-items: center;
  padding: 1rem 1.25rem;
  border-radius: 28px;
  background: var(--b-carte);
  color: var(--b-carte-txt);
}
.b4-num {
  position: relative;
  width: 64px;
  height: 64px;
  display: grid;
  place-items: center;
}
.b4-num svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.b4-num b {
  position: relative;
  font-size: 2.4rem;
  font-weight: 800;
  letter-spacing: -0.05em;
  color: var(--color-ink);
}
.b4-l h3 {
  font-size: 1.25rem;
}
.b4-l p {
  margin-top: 0.2rem;
  line-height: 1.4;
}
@media (min-width: 900px) {
  .b4-l {
    grid-template-columns: repeat(var(--n, 3), minmax(0, 1fr));
    gap: 20px;
  }
  .b4-l li {
    grid-template-columns: 1fr;
    align-items: start;
    padding: 1.5rem;
  }
}
```

### B5. Avant / après · [À VALIDER]

![B5. Avant / après](apercus/b05.webp)

- **Remplace** : l’argument « vous perdez du temps, nous vous en faisons gagner » écrit en paragraphe.
- **Contenu maximal** : 2 cartes, 3 lignes chacune (5 au plus), 8 mots au plus par ligne ; aucun chiffre de résultat hors catalogue.
- **Fonds** : ivoire ou sable (carte « avant » sable ou blanche, carte « après » en dégradé vedette) ; sur mocha, carte « avant » mocha doux.
- **Téléphone** : cartes l’une sous l’autre, flèche braise qui pointe vers le bas ; dès 900 px, côte à côte, flèche vers la droite.
- **Accessibilité** : deux listes titrées par du texte (« Avant », « Après ») ; croix et coches décoratives, le sens est dans le texte ; la flèche est `aria-hidden`.

```html
<section class="bloc b5" aria-labelledby="b5-t">
  <div class="w">
    <h2 id="b5-t">Ce qui <span class="accent">change</span></h2>
    <div class="b5-g">
      <div class="b5-c b5-av">
        <h3 class="b5-et">Avant</h3>
        <ul>
          <li>Des devis refaits à la main le soir</li>
          <li>Des relances oubliées</li>
          <li>Trois logiciels qui ne se parlent pas</li>
        </ul>
      </div>
      <span class="b5-fl" aria-hidden="true"
        ><svg viewBox="0 0 20 20"><use href="#fleche" /></svg
      ></span>
      <div class="b5-c b5-ap">
        <h3 class="b5-et">Après</h3>
        <ul>
          <li>Des devis préparés, relus par vous</li>
          <li>Des relances qui partent seules</li>
          <li>Un seul tableau, toujours à jour</li>
        </ul>
      </div>
    </div>
  </div>
</section>
```

```css
.b5-g {
  display: grid;
  gap: 12px;
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
}
.b5-c {
  border-radius: 32px;
  padding: clamp(1.25rem, 1rem + 1.5vw, 2rem);
}
.b5-et {
  display: inline-block;
  font-size: 0.9375rem;
  font-weight: 800;
  letter-spacing: 0;
  border-radius: 999px;
  padding: 0.2rem 0.85rem;
  rotate: -3deg;
}
.b5-av {
  background: var(--color-paper);
  color: var(--color-fg);
  --mk: var(--color-fg-soft);
  --ic: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='3' stroke-linecap='round'%3E%3Cpath d='M7 7l10 10M17 7 7 17'/%3E%3C/svg%3E");
}
:is(.f-mocha, .f-encre) .b5-av {
  background: var(--color-mocha-soft);
  color: var(--color-mocha-fg);
  --mk: var(--color-mocha-fg-muted);
}
.b5-av .b5-et {
  background: var(--color-mocha);
  color: var(--color-mocha-fg);
}
.b5-ap {
  background: var(--grad-vedette);
  color: var(--color-paper);
  --mk: var(--color-pep-safran);
  --ic: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m5 12.5 4.5 4.5L19 7.5'/%3E%3C/svg%3E");
}
.b5-ap .b5-et {
  background: var(--color-pep-safran);
  color: var(--color-ink);
}
.b5-c ul {
  list-style: none;
  margin: 1rem 0 0;
  padding: 0;
  display: grid;
  gap: 0.75rem;
  font-size: clamp(1.125rem, 1rem + 0.5vw, 1.375rem);
  font-weight: 700;
  line-height: 1.3;
}
.b5-c li {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
}
.b5-c li::before {
  content: "";
  flex: none;
  width: 1.5rem;
  height: 1.5rem;
  margin-top: 0.05em;
  background: var(--mk);
  mask: var(--ic) center / contain no-repeat;
}
.b5-fl {
  justify-self: center;
  z-index: 1;
  width: 56px;
  height: 56px;
  margin-block: -28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--color-pep-braise);
  color: var(--color-ink);
  rotate: 90deg;
  box-shadow: 0 0 0 6px var(--b-fond);
}
.b5-fl svg {
  width: 28px;
  height: 28px;
}
@media (min-width: 900px) {
  .b5-g {
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: stretch;
  }
  .b5-fl {
    align-self: center;
    rotate: 0deg;
    margin: 0 -28px;
  }
}
```

### B6. Comparatif visuel (2 ou 3 colonnes) · [À VALIDER]

![B6. Comparatif visuel (2 ou 3 colonnes)](apercus/b06.webp)

- **Remplace** : « Contrairement à…, nous… » en paragraphe ; un tableau à 10 lignes pour 3 critères qui comptent.
- **Contenu maximal** : 2 ou 3 colonnes ; 3 à 5 critères, les mêmes et dans le même ordre dans chaque colonne, 7 mots au plus ; une seule colonne mise en avant. Au-delà de 5 critères, un vrai `<table>` (B17 ou corps d’article).
- **Fonds** : sable ou ivoire (cartes blanches, colonne mise en avant en dégradé vedette) ; mocha (cartes mocha doux).
- **Téléphone** : une carte sous l’autre, la colonne mise en avant en premier ; dès 900 px, côte à côte.
- **Accessibilité** : chaque ligne dit « Oui » ou « Non » en texte masqué visuellement ; la coche et la croix ont des formes différentes (jamais la couleur seule).

```html
<section class="bloc b6 f-sable" aria-labelledby="b6-t">
  <div class="w">
    <h2 id="b6-t">Trois façons de <span class="accent">commencer</span></h2>
    <div class="b6-g">
      <article class="b6-c b6-v">
        <p class="b6-pil">Notre façon</p>
        <h3>Avec <span class="nw">Axion-IA.com</span></h3>
        <ul>
          <li class="oui"><span class="sr">Oui : </span>Les gains chiffrés avant de dépenser</li>
          <li class="oui"><span class="sr">Oui : </span>Installé dans vos logiciels</li>
          <li class="oui"><span class="sr">Oui : </span>Vos équipes formées</li>
        </ul>
      </article>
      <article class="b6-c">
        <h3>Un logiciel seul</h3>
        <ul>
          <li class="non"><span class="sr">Non : </span>Les gains chiffrés avant de dépenser</li>
          <li class="oui"><span class="sr">Oui : </span>Installé dans vos logiciels</li>
          <li class="non"><span class="sr">Non : </span>Vos équipes formées</li>
        </ul>
      </article>
      <article class="b6-c">
        <h3>Faire seul</h3>
        <ul>
          <li class="non"><span class="sr">Non : </span>Les gains chiffrés avant de dépenser</li>
          <li class="non"><span class="sr">Non : </span>Installé dans vos logiciels</li>
          <li class="non"><span class="sr">Non : </span>Vos équipes formées</li>
        </ul>
      </article>
    </div>
  </div>
</section>
```

```css
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.b6-g {
  display: grid;
  gap: 16px;
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
}
.b6-c {
  position: relative;
  border-radius: 32px;
  padding: clamp(1.25rem, 1rem + 1.5vw, 2rem);
  background: var(--b-carte);
  color: var(--b-carte-txt);
  --oui: var(--color-terracotta);
  --non: var(--color-fg-soft);
}
:is(.f-mocha, .f-encre) .b6-c {
  --oui: var(--color-pep-safran);
  --non: var(--color-mocha-fg-muted);
}
.b6-c h3 {
  font-size: clamp(1.4rem, 1.1rem + 1.2vw, 2rem);
  letter-spacing: -0.03em;
}
.b6-v {
  background: var(--grad-vedette);
  color: var(--color-paper);
  --oui: var(--color-pep-safran);
  box-shadow: 0 28px 50px -24px rgb(140 48 16 / 0.6);
}
.b6-pil {
  display: inline-block;
  margin-bottom: 0.75rem;
  background: var(--color-pep-safran);
  color: var(--color-ink);
  font-size: 0.9375rem;
  font-weight: 800;
  border-radius: 999px;
  padding: 0.2rem 0.85rem;
  rotate: -3deg;
}
.b6-c ul {
  list-style: none;
  margin: 1rem 0 0;
  padding: 0;
  display: grid;
  gap: 0.7rem;
  font-weight: 700;
  line-height: 1.3;
}
.b6-c li {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
}
.b6-c li::before {
  content: "";
  flex: none;
  width: 1.5rem;
  height: 1.5rem;
  mask: var(--ic) center / contain no-repeat;
  background: var(--mk);
}
.b6-c .oui {
  --ic: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m5 12.5 4.5 4.5L19 7.5'/%3E%3C/svg%3E");
  --mk: var(--oui);
}
.b6-c .non {
  --ic: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='3' stroke-linecap='round'%3E%3Cpath d='M7 7l10 10M17 7 7 17'/%3E%3C/svg%3E");
  --mk: var(--non);
  font-weight: 600;
}
@media (min-width: 900px) {
  .b6-g {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: start;
  }
}
```

### B7. Frise dans le temps · existe : pages de personne v4, « Le parcours de Camille »

![B7. Frise dans le temps](apercus/b07.webp)

- **Remplace** : « Après X, elle a rejoint Y, puis… » ; un historique en paragraphes.
- **Contenu maximal** : 3 à 5 dates ; date de 11 signes au plus (« 2014 – 2026 ») ; titre de 6 mots ; une phrase de 15 mots.
- **Fonds** : pêche, sable ou ivoire (trait brique foncé, points safran) ; mocha (trait corail, dates safran).
- **Téléphone** : frise verticale, trait en tirets à gauche ; dès 900 px, frise horizontale (`--n` = nombre de dates).
- **Accessibilité** : liste ordonnée, de la plus ancienne à la plus récente (ou l’inverse, mais annoncé dans le titre) ; points et trait décoratifs.

```html
<section class="bloc b7 f-peche" aria-labelledby="b7-t">
  <div class="w">
    <h2 id="b7-t">Le <span class="accent">parcours</span></h2>
    <ol class="b7-f" style="--n: 3">
      <li>
        <span class="b7-d">2008</span>
        <h3>BTS gestion des PME</h3>
        <p>Une formation pensée pour les petites entreprises.</p>
      </li>
      <li>
        <span class="b7-d">2014</span>
        <h3>Négoce de matériaux</h3>
        <p>Conseil aux artisans, au comptoir puis sur les chantiers.</p>
      </li>
      <li>
        <span class="b7-d">2026</span>
        <h3>Réseau <span class="nw">Axion-IA.com</span></h3>
        <p>Elle présente les dirigeants qu’elle connaît.</p>
      </li>
    </ol>
  </div>
</section>
```

```css
.b7-f {
  position: relative;
  list-style: none;
  margin: clamp(1.5rem, 3vw, 2.5rem) 0 0;
  padding: 0;
  display: grid;
  gap: 28px;
}
.b7-f::before {
  content: "";
  position: absolute;
  left: 11px;
  top: 14px;
  bottom: 14px;
  border-left: 4px dashed var(--b-acc);
}
.b7-f li {
  position: relative;
  padding-left: 46px;
}
.b7-f li::before {
  content: "";
  position: absolute;
  left: 0;
  top: 4px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--color-pep-safran);
  border: 4px solid var(--b-acc);
}
.b7-d {
  display: block;
  font-size: clamp(1.75rem, 1.3rem + 2vw, 3rem);
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1;
  color: var(--b-num);
}
.b7-f h3 {
  margin-top: 0.4rem;
  font-size: 1.25rem;
}
.b7-f p {
  margin-top: 0.25rem;
  max-width: 34ch;
  line-height: 1.4;
}
@media (min-width: 900px) {
  .b7-f {
    grid-template-columns: repeat(var(--n, 4), minmax(0, 1fr));
    gap: 24px;
  }
  .b7-f::before {
    left: 0;
    right: 0;
    top: 11px;
    bottom: auto;
    border-left: 0;
    border-top: 4px dashed var(--b-acc);
  }
  .b7-f li {
    padding: 46px 0 0;
  }
}
```

### B8. Citation ou avis en grand · existe : pages de personne v4, « Ce que disent les clients » (avis à ruban) et citation à guillemets

![B8. Citation ou avis en grand](apercus/b08.webp)

- **Remplace** : « nos clients sont satisfaits » ; une preuve écrite en adjectifs.
- **Contenu maximal** : avis : 3 cartes (rendues seulement s’il existe 3 avis validés), 25 mots chacun, prénom + prestation ; citation seule en grand (validée) : une vraie phrase d’un vrai client, avec son prénom et son métier, 30 mots au plus, une par page ; le bloc est masqué tant qu’aucun avis n’est validé.
- **Fonds** : sable, ivoire ou pêche (cartes blanche, safran, pêche vive) ; mocha (mêmes cartes, texte `#1a1815`).
- **Téléphone** : une carte par ligne ; les rotations (−1,5° à +1,2°) restent, c’est le seul élément incliné de l’écran.
- **Accessibilité** : `figure` + `blockquote` + `figcaption` ; note en `role="img"` avec `aria-label="5 sur 5"` ; aucun JSON-LD d’avis dans ce bloc ; jamais d’avis inventé.

```html
<section class="bloc b8 f-sable" aria-labelledby="b8-t">
  <div class="w">
    <h2 id="b8-t">Ce que disent les <span class="accent">clients</span></h2>
    <ul class="b8-g">
      <li class="b8-a b8-1">
        <figure>
          <div class="b8-et" role="img" aria-label="5 sur 5">
            <svg viewBox="0 0 20 20"><use href="#st" /></svg
            ><svg viewBox="0 0 20 20"><use href="#st" /></svg
            ><svg viewBox="0 0 20 20"><use href="#st" /></svg
            ><svg viewBox="0 0 20 20"><use href="#st" /></svg
            ><svg viewBox="0 0 20 20"><use href="#st" /></svg>
          </div>
          <blockquote>
            <p>Une journée très concrète, on est repartis avec trois choses à automatiser.</p>
          </blockquote>
          <figcaption><strong>Julien</strong>Journée IA · avis relu</figcaption>
        </figure>
      </li>
      <li class="b8-a b8-2">
        <figure>
          <div class="b8-et" role="img" aria-label="5 sur 5">
            <svg viewBox="0 0 20 20"><use href="#st" /></svg
            ><svg viewBox="0 0 20 20"><use href="#st" /></svg
            ><svg viewBox="0 0 20 20"><use href="#st" /></svg
            ><svg viewBox="0 0 20 20"><use href="#st" /></svg
            ><svg viewBox="0 0 20 20"><use href="#st" /></svg>
          </div>
          <blockquote>
            <p>Des explications claires, et une équipe qui a installé les outils avec nous.</p>
          </blockquote>
          <figcaption><strong>Sophie</strong>Formation · avis relu</figcaption>
        </figure>
      </li>
      <li class="b8-a b8-3">
        <figure>
          <div class="b8-et" role="img" aria-label="4 sur 5">
            <svg viewBox="0 0 20 20"><use href="#st" /></svg
            ><svg viewBox="0 0 20 20"><use href="#st" /></svg
            ><svg viewBox="0 0 20 20"><use href="#st" /></svg
            ><svg viewBox="0 0 20 20"><use href="#st" /></svg
            ><svg class="vide" viewBox="0 0 20 20"><use href="#st-v" /></svg>
          </div>
          <blockquote>
            <p>Le rapport chiffré nous a aidés à choisir par où commencer.</p>
          </blockquote>
          <figcaption><strong>Marc</strong>Journée IA · avis relu</figcaption>
        </figure>
      </li>
    </ul>
  </div>
</section>
```

```css
.b8-g {
  list-style: none;
  margin: clamp(2rem, 4vw, 3.25rem) 0 0;
  padding: 0;
  display: grid;
  gap: 30px;
}
.b8-a {
  position: relative;
  padding: 34px 22px 22px;
  border-radius: 28px;
  color: var(--color-fg);
  rotate: var(--rot, 0deg);
  box-shadow: 0 22px 44px -26px rgb(26 24 21 / 0.7);
}
.b8-a::before {
  /* ruban adhésif */
  content: "";
  position: absolute;
  top: -12px;
  left: 50%;
  width: 92px;
  height: 26px;
  translate: -50% 0;
  rotate: -3deg;
  border-radius: 6px;
  background: var(--color-terracotta);
  opacity: 0.9;
}
.b8-a figure {
  margin: 0;
}
.b8-1 {
  background: var(--color-paper);
  --rot: -1.5deg;
}
.b8-2 {
  background: var(--color-pep-safran);
  --rot: 1.2deg;
}
.b8-3 {
  background: var(--color-pep-peche);
  --rot: -0.8deg;
}
.b8-et {
  display: flex;
  gap: 3px;
  color: var(--color-terracotta);
}
.b8-2 .b8-et {
  color: var(--color-ink);
}
.b8-et svg {
  width: 24px;
  height: 24px;
}
.b8-a blockquote {
  margin: 14px 0 0;
  font-size: clamp(1.125rem, 1rem + 0.5vw, 1.375rem);
  font-weight: 600;
  line-height: 1.4;
}
.b8-a figcaption {
  margin-top: 16px;
  font-size: 0.9375rem;
}
.b8-a figcaption strong {
  display: block;
  font-size: 1.0625rem;
}
@media (min-width: 900px) {
  .b8-g {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
/* Citation seule en grand : une carte .b8-a, blockquote en clamp(1.75rem, 1.2rem + 2.6vw, 3.5rem), 800. */
```

### B9. Grille de cartes de personnes · existe : hub, « Les collaborateurs »

![B9. Grille de cartes de personnes](apercus/b09.webp)

- **Remplace** : une liste de noms ; un trombinoscope en tableau ; « notre équipe est composée de… ».
- **Contenu maximal** : une carte = arche (photo ou silhouette, D5 et D7), prénom, ville, rôle (forme + libellé), étiquette, une phrase de 10 mots au plus, un lien. 12 cartes par écran au plus ; au-delà, regrouper par rôle (tuiles D21).
- **Fonds** : ivoire ou sable ; cartes framboise douce (« elle ») ou mandarine douce (« lui ») dans la maquette du hub (point ouvert n° 1 du § 21).
- **Téléphone** : 1 colonne, 2 dès 600 px, 3 dès 900 px, 4 dès 1200 px ; la carte entière est cliquable.
- **Accessibilité** : le lien « Voir la page de … » porte le nom ; la silhouette est `aria-hidden` ; le rôle est écrit (forme jamais seule) ; focus visible sur la carte entière (`:has(:focus-visible)`).

```html
<section class="bloc b9" aria-labelledby="b9-t">
  <div class="w">
    <h2 id="b9-t">Les <span class="accent">collaborateurs</span></h2>
    <div class="b9-g">
      <article class="b9-c b9-f">
        <div class="ar ar-f">
          <svg
            class="sil"
            viewBox="0 0 200 250"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
          >
            <use href="#f2" />
          </svg>
        </div>
        <span class="b9-etq">collaboratrice</span>
        <h3>Léa</h3>
        <p class="b9-v">
          <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-pin" /></svg>Bordeaux
        </p>
        <p class="b9-r">
          <svg
            class="b9-mk"
            viewBox="0 0 24 24"
            aria-hidden="true"
            style="color: var(--color-role-specialiste)"
          >
            <use href="#m-spec" /></svg
          >Spécialiste IA
        </p>
        <p class="b9-p">Viticulture, hôtellerie : l’IA au service du terrain.</p>
        <a class="b9-l" href="/fr/equipe/lea-bordeaux"
          >Voir la page de Léa
          <svg viewBox="0 0 20 20" aria-hidden="true"><use href="#fleche" /></svg
        ></a>
      </article>
      <article class="b9-c b9-m">
        <div class="ar ar-m">
          <svg
            class="sil"
            viewBox="0 0 200 250"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
          >
            <use href="#m1" />
          </svg>
        </div>
        <span class="b9-etq">collaborateur</span>
        <h3>Julien</h3>
        <p class="b9-v">
          <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-pin" /></svg>Lyon
        </p>
        <p class="b9-r">
          <svg
            class="b9-mk"
            viewBox="0 0 24 24"
            aria-hidden="true"
            style="color: var(--color-role-developpement)"
          >
            <use href="#m-dev" /></svg
          >Développeur
        </p>
        <p class="b9-p">Brancher l’IA dans les logiciels que vous avez déjà.</p>
        <a class="b9-l" href="/fr/equipe/julien-lyon"
          >Voir la page de Julien
          <svg viewBox="0 0 20 20" aria-hidden="true"><use href="#fleche" /></svg
        ></a>
      </article>
      <article class="b9-c b9-f">
        <div class="ar ar-f">
          <svg
            class="sil"
            viewBox="0 0 200 250"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
          >
            <use href="#f3" />
          </svg>
        </div>
        <span class="b9-etq">collaboratrice</span>
        <h3>Camille</h3>
        <p class="b9-v">
          <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-pin" /></svg>Lyon
        </p>
        <p class="b9-r">
          <svg
            class="b9-mk"
            viewBox="0 0 24 24"
            aria-hidden="true"
            style="color: var(--color-role-relation)"
          >
            <use href="#m-rel" /></svg
          >Présente Axion-IA.com
        </p>
        <p class="b9-p">Le BTP et l’artisanat lyonnais, de l’intérieur.</p>
        <a class="b9-l" href="/fr/equipe/camille-lyon"
          >Voir la page de Camille
          <svg viewBox="0 0 20 20" aria-hidden="true"><use href="#fleche" /></svg
        ></a>
      </article>
    </div>
  </div>
</section>
```

```css
/* + recettes D5 (arches) et D7 (silhouettes) */
.b9-g {
  display: grid;
  gap: 16px;
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
  grid-template-columns: minmax(0, 1fr);
}
@media (min-width: 600px) {
  .b9-g {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 900px) {
  .b9-g {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (min-width: 1200px) {
  .b9-g {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.b9-c {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.45rem;
  padding: 1.25rem 1.25rem 1.1rem;
  border-radius: 32px;
  color: var(--color-fg);
}
.b9-f {
  --acc: var(--color-pep-framboise);
  --vif: var(--color-pep-framboise-vif);
  background: var(--color-pep-framboise-soft);
}
.b9-m {
  --acc: var(--color-pep-mandarine-deep);
  --vif: var(--color-pep-mandarine);
  background: var(--color-pep-mandarine-soft);
}
.b9-c::before {
  content: "";
  position: absolute;
  z-index: -1;
  right: -22%;
  top: -8%;
  width: 78%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--vif);
  opacity: 0.28;
}
.b9-c .ar {
  width: 72%;
  align-self: center;
  margin-bottom: 0.6rem;
  border: 4px solid var(--color-paper);
}
.b9-etq {
  position: absolute;
  top: 1rem;
  left: 1rem;
  background: var(--acc);
  color: var(--color-paper);
  font-size: 0.8125rem;
  font-weight: 800;
  border-radius: 999px;
  padding: 0.1rem 0.65rem;
}
.b9-c h3 {
  font-size: clamp(2rem, 1.6rem + 1.2vw, 2.6rem);
  letter-spacing: -0.04em;
  line-height: 1;
}
.b9-v,
.b9-r {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-weight: 600;
}
.b9-v svg {
  width: 18px;
  height: 18px;
  fill: none;
  color: var(--acc);
}
.b9-mk {
  width: 22px;
  height: 22px;
  fill: currentColor;
}
.b9-p {
  font-size: 1.0625rem;
  line-height: 1.4;
  max-width: 30ch;
}
.b9-l {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 44px;
  margin-top: auto;
  font-weight: 800;
  color: var(--acc);
  text-decoration: underline;
  text-decoration-thickness: 3px;
  text-underline-offset: 5px;
}
.b9-l svg {
  width: 20px;
  height: 20px;
}
.b9-l::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
}
.b9-c:has(.b9-l:focus-visible) {
  outline: 3px solid var(--color-mocha);
  outline-offset: 3px;
}
.b9-l:focus-visible {
  outline: none;
}
@media (prefers-reduced-motion: no-preference) {
  .b9-c {
    transition: translate 0.25s;
  }
  .b9-c:hover {
    translate: 0 -8px;
  }
}
```

### B10. Tuiles à pictogramme (vedette + 3) · existe : hub, « Ce que fait Axion-IA.com »

![B10. Tuiles à pictogramme (vedette + 3)](apercus/b10.webp)

- **Remplace** : la liste des services en paragraphes ; quatre sous-titres H3 suivis de texte.
- **Contenu maximal** : 1 tuile vedette (H3 de 2 mots, 20 mots, 1 bouton, 1 pilule) + 3 tuiles (H3 de 1 à 2 mots, 15 mots, 1 lien) ; 4 tuiles au plus.
- **Fonds** : ivoire ou sable ; tuiles pêche, mandarine douce, framboise douce ; vedette en dégradé vedette (§ 9) avec soleil (D13) ; le bout `#e2491a` de la maquette est remplacé par `#c24a1b`, car le paragraphe de la vedette passe dessus (blanc 4,04:1 mesuré).
- **Téléphone** : une tuile sous l’autre, vedette en premier ; dès 900 px, vedette à gauche sur 3 rangs.
- **Accessibilité** : lien étiré sur la tuile, focus sur la tuile entière ; texte blanc sur la partie foncée du dégradé seulement ; icône `aria-hidden`.

```html
<section class="bloc b10" aria-labelledby="b10-t">
  <div class="w">
    <h2 id="b10-t">Ce que fait <span class="accent nw">Axion-IA.com</span></h2>
    <div class="b10-g">
      <article class="b10-v">
        <span class="b10-sun" aria-hidden="true"></span>
        <span class="b10-ib" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><use href="#ico-jour" /></svg
        ></span>
        <span class="b10-pil">La porte d’entrée</span>
        <h3>Journée IA</h3>
        <p>Une journée dans vos locaux pour savoir où l’IA vous fait gagner du temps.</p>
        <a class="btn" href="/fr/journee-ia"
          >Découvrir la Journée IA
          <svg viewBox="0 0 20 20" aria-hidden="true"><use href="#fleche" /></svg
        ></a>
      </article>
      <article class="b10-t b10-1">
        <span class="b10-i" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><use href="#ico-form" /></svg
        ></span>
        <h3>Formation</h3>
        <p>Vos équipes apprennent l’IA sur vos vrais cas.</p>
        <a href="/fr/formations"
          >Voir les formations
          <svg viewBox="0 0 20 20" aria-hidden="true"><use href="#fleche" /></svg
        ></a>
      </article>
      <article class="b10-t b10-2">
        <span class="b10-i" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><use href="#ico-integ" /></svg
        ></span>
        <h3>Intégration</h3>
        <p>Nous branchons l’IA dans vos logiciels.</p>
        <a href="/fr/implementation"
          >Voir l’intégration
          <svg viewBox="0 0 20 20" aria-hidden="true"><use href="#fleche" /></svg
        ></a>
      </article>
      <article class="b10-t b10-3">
        <span class="b10-i" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><use href="#ico-coach" /></svg
        ></span>
        <h3>Coaching</h3>
        <p>En tête à tête, à votre rythme.</p>
        <a href="/fr/un-a-un"
          >Voir le coaching <svg viewBox="0 0 20 20" aria-hidden="true"><use href="#fleche" /></svg
        ></a>
      </article>
    </div>
  </div>
</section>
```

```css
.b10-g {
  display: grid;
  gap: 16px;
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
}
@media (min-width: 900px) {
  .b10-g {
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  }
  .b10-v {
    grid-row: span 3;
  }
}
.b10-v {
  position: relative;
  overflow: hidden;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1rem;
  min-height: 340px;
  padding: clamp(1.5rem, 1rem + 2.5vw, 3rem);
  border-radius: 36px;
  color: var(--color-paper);
  background: var(
    --grad-vedette
  ); /* le hub finit sur #e2491a : blanc 4,04:1, refusé pour un texte de moins de 24 px */
}
.b10-sun {
  position: absolute;
  z-index: -1;
  right: -18%;
  bottom: -24%;
  width: 70%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(
    circle at 40% 38%,
    var(--color-pep-jaune-clair) 0%,
    var(--color-pep-safran) 26%,
    var(--color-pep-braise) 60%,
    rgb(255 90 31 / 0) 74%
  );
}
.b10-ib {
  width: 76px;
  height: 76px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--color-mocha-fg);
  color: var(--color-terracotta-deep);
}
.b10-ib svg {
  width: 42px;
  height: 42px;
  fill: none;
}
.b10-pil {
  background: var(--color-pep-safran);
  color: var(--color-ink);
  font-weight: 800;
  font-size: 0.9375rem;
  border-radius: 999px;
  padding: 0.2rem 0.85rem;
  rotate: -3deg;
}
.b10-v h3 {
  font-size: clamp(2.4rem, 1.5rem + 4vw, 4.75rem);
  letter-spacing: -0.05em;
  line-height: 0.95;
}
.b10-v p {
  max-width: 26ch;
  font-size: clamp(1.15rem, 1rem + 0.7vw, 1.5rem);
  line-height: 1.35;
  font-weight: 600;
}
.b10-v .btn {
  margin-top: auto;
  background: var(--color-mocha-fg);
  color: var(--color-terracotta-deep);
}
.b10-t {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.25rem 1rem;
  align-items: start;
  padding: 1.25rem 1.4rem;
  border-radius: 32px;
  color: var(--color-fg);
}
.b10-i {
  grid-row: span 3;
  width: 60px;
  height: 60px;
  border-radius: 20px;
  display: grid;
  place-items: center;
  background: var(--tc);
  color: var(--color-paper);
}
.b10-i svg {
  width: 32px;
  height: 32px;
  fill: none;
}
.b10-t h3 {
  font-size: 1.625rem;
  letter-spacing: -0.03em;
}
.b10-t p {
  max-width: 34ch;
  font-size: 1.0625rem;
  line-height: 1.4;
}
.b10-t a {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 44px;
  font-weight: 800;
  color: var(--tt);
  text-decoration: underline;
  text-decoration-thickness: 3px;
  text-underline-offset: 5px;
}
.b10-t a svg {
  width: 20px;
  height: 20px;
}
.b10-t a::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
}
.b10-t:has(a:focus-visible) {
  outline: 3px solid var(--color-mocha);
  outline-offset: 3px;
}
.b10-t a:focus-visible {
  outline: none;
}
.b10-1 {
  background: var(--color-terracotta-soft);
  --tc: var(--color-terracotta);
  --tt: var(--color-terracotta-deep);
}
.b10-2 {
  background: var(--color-pep-mandarine-soft);
  --tc: var(--color-role-developpement);
  --tt: #0d5538;
}
.b10-3 {
  background: var(--color-pep-framboise-soft);
  --tc: var(--color-pep-framboise);
  --tt: var(--color-pep-framboise);
}
```

### B11. Carte (France, région) · existe : hub, « Où sont les collaborateurs »

![B11. Carte (France, région)](apercus/b11.webp)

- **Remplace** : une liste de villes en texte seul ; « nous intervenons partout en France ».
- **Contenu maximal** : 30 points au plus ; légende de 4 lignes (les rôles), chiffre safran à droite ; 1 phrase d’accompagnement. Une carte régionale suit la même recette avec le tracé de la région.
- **Fonds** : encre seulement (trame de points D20, halos braise et framboise D14).
- **Téléphone** : carte pleine largeur, légende dessous ; points de 44 px de cible ; les villes proches se regroupent en une bulle chiffrée (hub).
- **Accessibilité** : chaque point est un lien nommé « Prénom, rôle, ville » ; la carte est doublée d’une liste par région en texte (hub) ; les formes de rôle sont doublées du libellé dans la légende ; la pulsation (`onde`) est sous `prefers-reduced-motion: no-preference`.

```html
<section class="bloc b11 f-encre" aria-labelledby="b11-t">
  <div class="w">
    <h2 id="b11-t">Où sont les <span class="accent">collaborateurs</span></h2>
    <div class="b11-g">
      <div class="b11-c">
        <svg class="b11-fr" viewBox="0 0 1000 962" aria-hidden="true"><use href="#france" /></svg>
        <a
          class="b11-p"
          style="left: 63.89%; top: 52.6%; color: var(--color-role-relation)"
          href="/fr/equipe/camille-lyon"
          aria-label="Camille, Présente Axion-IA.com, Lyon"
          ><svg viewBox="0 0 24 24"><use href="#m-rel" /></svg
        ></a>
        <a
          class="b11-p"
          style="left: 27.72%; top: 64%; color: var(--color-role-specialiste)"
          href="/fr/equipe/lea-bordeaux"
          aria-label="Léa, Spécialiste IA, Bordeaux"
          ><svg viewBox="0 0 24 24"><use href="#m-spec" /></svg
        ></a>
        <a
          class="b11-p"
          style="left: 52.1%; top: 7.51%; color: var(--color-role-developpement)"
          href="/fr/equipe/karim-lille"
          aria-label="Karim, Développeur, Lille"
          ><svg viewBox="0 0 24 24"><use href="#m-dev" /></svg
        ></a>
        <a
          class="b11-p"
          style="left: 81.55%; top: 26.85%; color: var(--color-role-partenaire)"
          href="/fr/equipe/claire-strasbourg"
          aria-label="Claire, Partenaire, Strasbourg"
          ><svg viewBox="0 0 24 24"><use href="#m-part" /></svg
        ></a>
        <a
          class="b11-p"
          style="left: 68.12%; top: 79.51%; color: var(--color-role-specialiste)"
          href="/fr/equipe/mathieu-marseille"
          aria-label="Mathieu, Spécialiste IA, Marseille"
          ><svg viewBox="0 0 24 24"><use href="#m-spec" /></svg
        ></a>
        <a
          class="b11-p"
          style="left: 22.47%; top: 40.25%; color: var(--color-role-relation)"
          href="/fr/equipe/thomas-nantes"
          aria-label="Thomas, Présente Axion-IA.com, Nantes"
          ><svg viewBox="0 0 24 24"><use href="#m-rel" /></svg
        ></a>
      </div>
      <div class="b11-leg">
        <h3>Par rôle</h3>
        <ul>
          <li>
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              style="color: var(--color-role-specialiste)"
            >
              <use href="#m-spec" /></svg
            ><span>Spécialistes IA</span><b>3</b>
          </li>
          <li>
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              style="color: var(--color-role-developpement)"
            >
              <use href="#m-dev" /></svg
            ><span>Développeurs</span><b>3</b>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true" style="color: var(--color-role-relation)">
              <use href="#m-rel" /></svg
            ><span>Présente Axion-IA.com</span><b>3</b>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true" style="color: var(--color-role-partenaire)">
              <use href="#m-part" /></svg
            ><span>Partenaires</span><b>2</b>
          </li>
        </ul>
      </div>
    </div>
  </div>
</section>
```

```css
/* tracé #france : symbole de la carte du hub (viewBox 0 0 1000 962), rempli d'un dégradé ivoire → pêche */
.b11::before,
.b11::after {
  content: "";
  position: absolute;
  z-index: -1;
  aspect-ratio: 1;
}
.b11::before {
  left: -10%;
  top: -10%;
  width: 60%;
  background: radial-gradient(circle, rgb(255 90 31 / 0.22), transparent 65%);
}
.b11::after {
  right: -12%;
  bottom: 8%;
  width: 55%;
  background: radial-gradient(circle, rgb(176 23 74 / 0.28), transparent 65%);
}
.b11 .accent {
  color: var(--color-pep-safran);
}
.b11-g {
  display: grid;
  gap: 1.5rem;
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
  align-items: start;
}
@media (min-width: 900px) {
  .b11-g {
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  }
}
.b11-c {
  position: relative;
  aspect-ratio: 1000 / 962;
  border-radius: 36px;
  border: 1px solid rgb(247 243 234 / 0.14);
  background:
    radial-gradient(rgb(247 243 234 / 0.17) 1.4px, transparent 1.6px) 0 0 / 22px 22px,
    radial-gradient(70% 60% at 62% 45%, #3b312a, #241f1b);
}
.b11-fr {
  position: absolute;
  inset: 6%;
  width: 88%;
  height: 88%;
  filter: drop-shadow(0 22px 22px rgb(0 0 0 / 0.5));
}
.b11-p {
  position: absolute;
  width: 44px;
  height: 44px;
  translate: -50% -50%;
  display: grid;
  place-items: center;
  border-radius: 50%;
}
.b11-p svg {
  width: 26px;
  height: 26px;
  fill: currentColor;
  filter: drop-shadow(0 2px 3px rgb(40 20 0 / 0.45));
}
.b11-p:focus-visible {
  outline: 3px solid var(--color-ink);
  outline-offset: -2px;
  background: rgb(255 255 255 / 0.8);
}
.b11-leg {
  border-radius: 28px;
  padding: 1.25rem;
  background: rgb(255 255 255 / 0.07);
  border: 1px solid rgb(247 243 234 / 0.16);
}
.b11-leg h3 {
  font-size: 1.25rem;
}
.b11-leg ul {
  list-style: none;
  margin: 1rem 0 0;
  padding: 0;
  display: grid;
  gap: 10px;
}
.b11-leg li {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  min-height: 56px;
  padding: 0.55rem 0.9rem 0.55rem 0.7rem;
  border-radius: 20px;
  background: rgb(247 243 234 / 0.08);
}
.b11-leg li svg {
  width: 34px;
  height: 34px;
  fill: currentColor;
}
.b11-leg span {
  flex: 1;
  font-weight: 700;
  line-height: 1.2;
}
.b11-leg b {
  font-size: 1.75rem;
  font-weight: 800;
  letter-spacing: -0.04em;
  color: var(--color-pep-safran);
}
```

#### B11 bis. Carte de France de référence : format, gestes et tailles (décision du dirigeant, 22/12/2026)

Il existe UNE carte de France sur le site : `CarteFranceUnique` (`src/components/carte-france/`). Accueil, pages vitrines, pages de personne, page des apporteurs, hub de l'équipe : toutes posent la même scène (`SceneCarte`), donc le même dessin, le même zoom et les mêmes gestes. Aucune page ne redessine la France (garde : `__tests__/aucune-autre-carte.spec.ts`). Démonstration interne : `/fr/design/carte`.

**Format (un seul panneau sombre, large)**

| Largeur du panneau               | Scène (zone de zoom) | Disposition                                                                                                                                                                                                                                                                |
| -------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 900 px et plus (1280 px au plus) | 16/9                 | La France à droite, sur toute la hauteur (au moins 560 px de haut à 1440 px d'écran). Compteurs, légende, liens et outre-mer DANS le panneau, à gauche. La zone de zoom est tout le panneau : la carte zoomée passe sous la colonne de texte, derrière un dégradé du fond. |
| 600 à 899 px                     | 4/3                  | Compteurs au-dessus, carte, puis légende.                                                                                                                                                                                                                                  |
| moins de 600 px                  | environ 1/1          | Panneau pleine largeur ; compteurs sur une ligne de 3 au-dessus ; carte sur toute la largeur ; commandes en ligne, en bas à droite ; rien ne déborde.                                                                                                                      |

Les listes (régions, personnes) suivent en pied de panneau : elles sont l'équivalent texte de la carte. Les chiffres (personnes, rôles, régions) gardent leur style : terracotta sur mocha, chiffres alignés, libellé dessous. Sans personne publiée, la carte montre les villes et régions où Axion-IA.com intervient, le siège nommé : jamais un bloc vide.

**Zoom net**

- Paliers : ×1, ×2, ×4, ×8. Animation de 250 ms avec amorti, ancrée sous le curseur ou les doigts ; aucune avec `prefers-reduced-motion`.
- Un seul calque (dessin + points) est transformé (`translate() scale()`), image par image, sans passer par React. `will-change` seulement pendant le geste.
- Tout garde sa taille à l'écran, de ×1 à ×8 : contour de 2 px (par la feuille seule, sans `vector-effect` dans la scène), grains de la trame (la trame est redessinée à chaque palier, les grains du palier précédent restent à leur place), points de rôle, pastilles (44 px), noms (0,75 rem).
- Sous ×1,05 la vue revient exactement à la vue d'ensemble. Au-delà des bornes la carte résiste puis revient : jamais de butée sèche, jamais de glissement latéral au dézoom.

**Gestes**

| Geste                                                                                                 | Effet                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Boutons « + », « − », « Recentrer » (44 px, en bas à droite, info-bulle, état désactivé en pointillé) | Palier suivant, palier précédent, vue d'ensemble. « + » se centre sur la zone visible la plus fournie en points. Un indicateur « ×2 » donne le niveau.                                                                        |
| Molette seule                                                                                         | La page défile. Si le curseur reste sur la carte une fois la molette arrêtée, un voile dit 1,5 s « Ctrl + molette pour zoomer » (« ⌘ » sur Mac), une seule fois par passage ; jamais pendant un simple défilement de la page. |
| Ctrl ou ⌘ + molette ; pincement du pavé tactile                                                       | Zoom sous le curseur (un cran = un palier ; le pincement est continu).                                                                                                                                                        |
| Double-clic, double-toucher                                                                           | Palier suivant, sur le point visé.                                                                                                                                                                                            |
| Glisser (carte zoomée)                                                                                | Déplace la carte, main ouverte puis fermée, légère inertie.                                                                                                                                                                   |
| Un doigt                                                                                              | La page défile, toujours. Sur la carte zoomée, un voile dit « Deux doigts pour déplacer la carte ».                                                                                                                           |
| Deux doigts                                                                                           | Déplacent et pincent.                                                                                                                                                                                                         |
| Clavier (depuis un bouton ou un point de la carte)                                                    | + et − : paliers ; 0 : vue d'ensemble ; flèches : déplacement. Tab n'est jamais capté.                                                                                                                                        |

**Lisibilité en zoom**

- Noms de villes par paliers : le siège toujours ; sur petit écran les villes les plus fournies à ×2, toutes celles qui ont un point à ×4 ; sur grand écran tous les noms sont candidats. Deux noms ne se recouvrent jamais : le moins important essaie l'autre côté de son point, puis se masque. Aucun nom sous les commandes ni sous la colonne de texte.
- Groupes : à la vue d'ensemble, le rendu du serveur (couronnes, « +N »). En zoomant, des villes voisines forment une pastille numérotée ; elle se scinde et se regroupe en fondu, les points glissant vers leur place. Un clic sur une pastille cadre ses membres avec une marge. Jusqu'à six personnes d'une même ville forment une couronne où chacune garde son point ; au-delà, ou au zoom maximal quand rien ne peut plus séparer le groupe, la pastille ouvre la liste de la ville.
- Grenoble reste visible sur la carte. Grenoble se cite parmi les autres villes d'intervention, jamais seule ni en tête ; l'adresse du siège reste dans les mentions légales.
- Rien ne recouvre le siège ni sa zone à toucher (44 px) : une personne ou un groupe trop proche est légèrement décalé, le siège jamais.
- Le nom d'un groupe est collé à son groupe (dessous, sinon à côté ou au-dessus) ; le nombre d'une couronne est en son centre.
- Écran tactile : les points s'affichent toujours, petites fiches allumées ou non. Allumées, sur une carte de moins de 480 px, la fiche s'ouvre en feuille au bas de l'écran, avec un bouton de fermeture ; au-delà, elle reste entière dans la carte.
- La carte porte ses propres couleurs et tailles de texte : aucune feuille de page n'en vise l'intérieur.
- Aucun texte de la carte sous 12 px à l'écran, noms de villes et de régions compris, à toutes les largeurs.
- Un nom long près du bord n'élargit jamais la page : la scène coupe en largeur.

**Carte par région** (page des apporteurs « Qui est dans votre région ? », hub et départements Implantations, observatoire) : la même scène, avec un point par région au lieu d'un point par personne (`usage="presence"` ou `usage="regions"`). Chaque point est un lien de 44 px vers la page de la région, avec sa petite fiche au survol, au clavier et au premier appui. Disque or : « Déjà présent » ; anneau pointillé : « Place libre » ; disque crème : rien n'est affirmé.

**Place dans la page** : le panneau prend toute la largeur du contenu ; le texte de la section passe au-dessus ou au-dessous, jamais dans une colonne à côté sur PC. Exception : le héros du hub Implantations, où la carte occupe la moitié droite. Sans personne publiée, `usage="reference"` : jamais une image de fond de carte.

**Performance** : l'îlot de zoom est chargé en différé (à l'approche de la carte ou au premier geste) ; il se pose en superposition, sans déplacer la page (CLS 0) ; sans JavaScript, la carte est la vue d'ensemble et les listes restent.

### B12. Question-réponse repliable · existe : hub, « Vos questions »

![B12. Question-réponse repliable](apercus/b12.webp)

- **Remplace** : une FAQ dépliée de 15 questions ; les longues explications qui alourdissent la page (V11).
- **Contenu maximal** : 4 à 6 questions visibles (8 au plus), question de 12 mots au plus, réponse de 60 mots au plus ; le texte de la réponse = le JSON-LD, au mot près.
- **Fonds** : ivoire ou sable seulement (cartes blanches, ouverte en pêche) ; jamais sur fond sombre.
- **Téléphone** : titre au-dessus, cartes pleine largeur ; dès 1000 px, titre collant à gauche (4 colonnes sur 12).
- **Accessibilité** : `<details name="faq">` natif (une seule ouverte, zéro JavaScript) ; le « + » est un décor, l’état est annoncé par l’élément natif ; cible de 60 px.

```html
<section class="bloc b12" aria-labelledby="b12-t">
  <div class="w b12-g">
    <h2 id="b12-t">Vos <span class="accent">questions</span></h2>
    <div class="b12-l">
      <details name="faq" open>
        <summary>
          <span>Qui travaille chez <span class="nw">Axion-IA.com</span> ?</span>
        </summary>
        <p>Une entreprise française et ses collaborateurs, répartis partout en France.</p>
      </details>
      <details name="faq">
        <summary><span>Intervenez-vous partout en France ?</span></summary>
        <p>Oui, La Réunion comprise. Si personne n’est près de chez vous, réservez un appel.</p>
      </details>
      <details name="faq">
        <summary><span>Comment contacter un collaborateur ?</span></summary>
        <p>Depuis sa page, avec le bouton « Écrire à… ».</p>
      </details>
    </div>
  </div>
</section>
```

```css
.b12-g {
  display: grid;
  gap: 1.5rem;
}
@media (min-width: 1000px) {
  .b12-g {
    grid-template-columns: minmax(0, 4fr) minmax(0, 8fr);
    gap: 20px;
  }
  .b12-g h2 {
    position: sticky;
    top: 2rem;
    align-self: start;
  }
}
.b12-l {
  display: grid;
  gap: 12px;
}
.b12-l details {
  padding: 0 clamp(1.1rem, 1rem + 1vw, 1.75rem);
  border-radius: 26px;
  background: var(--color-paper);
  color: var(--color-fg);
  box-shadow:
    0 1px 2px rgb(42 37 32 / 0.06),
    0 12px 24px -18px rgb(42 37 32 / 0.35);
}
.b12-l details[open] {
  background: var(--color-terracotta-soft);
}
.b12-l summary {
  list-style: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 60px;
  padding: 1rem 0;
  font-weight: 800;
  font-size: clamp(1.0625rem, 1rem + 0.4vw, 1.3rem);
  letter-spacing: -0.015em;
  line-height: 1.25;
}
.b12-l summary::-webkit-details-marker {
  display: none;
}
.b12-l summary::after {
  content: "";
  flex: none;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--color-terracotta)
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='M12 6v12M6 12h12'/%3E%3C/svg%3E")
    center / 20px no-repeat;
  transition: rotate 0.25s;
}
.b12-l details[open] summary::after {
  rotate: 45deg;
}
.b12-l details p {
  padding-bottom: 1.25rem;
  max-width: 62ch;
  line-height: 1.5;
}
```

### B13. Schéma de parcours (3 à 5 nœuds) · [À VALIDER]

![B13. Schéma de parcours (3 à 5 nœuds)](apercus/b13.webp)

- **Remplace** : « qui fait quoi » expliqué en paragraphe ; un organigramme en texte. Inspiré de la mise en relation des pages v4 (trajectoire D19).
- **Contenu maximal** : 3 à 5 nœuds ; un nœud = un disque à icône, un nom de 3 mots, une ligne de 8 mots ; un seul sens de lecture.
- **Fonds** : mocha ou encre (disques ivoire chaud, trajectoire safran) ; sable ou ivoire (disques blancs, trajectoire brique).
- **Téléphone** : nœuds en colonne, trajectoire verticale ; dès 900 px, en ligne.
- **Accessibilité** : liste ordonnée ; la trajectoire est un décor ; chaque nœud dit en texte qui agit.

```html
<section class="bloc b13 f-mocha" aria-labelledby="b13-t">
  <div class="w">
    <h2 id="b13-t">Qui fait <span class="accent">quoi</span></h2>
    <ol class="b13-l" style="--n: 4">
      <li>
        <span class="b13-d" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><use href="#ico-person" /></svg
        ></span>
        <h3>Vous</h3>
        <p>Vous décrivez votre besoin.</p>
      </li>
      <li>
        <span class="b13-d" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><use href="#ico-pin" /></svg
        ></span>
        <h3>Le collaborateur</h3>
        <p>Il fait les présentations, près de chez vous.</p>
      </li>
      <li>
        <span class="b13-d" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><use href="#ico-jour" /></svg
        ></span>
        <h3><span class="nw">Axion-IA.com</span></h3>
        <p>Chiffre les gains et fait la proposition.</p>
      </li>
      <li>
        <span class="b13-d" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><use href="#ico-integ" /></svg
        ></span>
        <h3>La mission</h3>
        <p>Formation et intégration, de A à Z.</p>
      </li>
    </ol>
  </div>
</section>
```

```css
.b13-l {
  position: relative;
  list-style: none;
  margin: clamp(1.5rem, 3vw, 2.5rem) 0 0;
  padding: 0;
  display: grid;
  gap: 28px;
  --trait: var(--color-terracotta);
  --disque: var(--color-paper);
}
:is(.f-mocha, .f-encre) .b13-l {
  --trait: var(--color-pep-safran);
  --disque: var(--color-mocha-fg);
}
.b13-l::before {
  /* trajectoire D19 */
  content: "";
  position: absolute;
  left: 40px;
  top: 40px;
  bottom: 40px;
  border-left: 6px dotted var(--trait);
}
.b13-l li {
  position: relative;
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr);
  column-gap: 1rem;
  align-items: center;
}
.b13-d {
  grid-row: span 2;
  width: 80px;
  height: 80px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--disque);
  color: var(--color-terracotta-deep);
  box-shadow:
    0 0 0 5px var(--b-fond),
    0 14px 22px -12px rgb(20 16 14 / 0.6);
}
.b13-d svg {
  width: 40px;
  height: 40px;
  fill: none;
}
.b13-l h3 {
  align-self: end;
  font-size: clamp(1.25rem, 1.1rem + 0.6vw, 1.6rem);
  letter-spacing: -0.02em;
}
.b13-l p {
  align-self: start;
  margin-top: 0.2rem;
  line-height: 1.4;
  max-width: 28ch;
}
@media (min-width: 900px) {
  .b13-l {
    grid-template-columns: repeat(var(--n, 4), minmax(0, 1fr));
    gap: 24px;
  }
  .b13-l::before {
    left: 48px;
    right: 48px;
    top: 37px;
    bottom: auto;
    border-left: 0;
    border-top: 6px dotted var(--trait);
  }
  .b13-l li {
    grid-template-columns: 1fr;
    justify-items: start;
  }
  .b13-d {
    grid-row: auto;
    margin-bottom: 1rem;
  }
}
```

### B14. Galerie de photos de terrain · [À VALIDER]

![B14. Galerie de photos de terrain](apercus/b14.webp)

- **Remplace** : « nous intervenons dans vos locaux » sans preuve ; une photo d’illustration de banque d’images.
- **Contenu maximal** : 3 à 5 vraies photos (§ 10 : accord écrit, aucune banque d’images) ; légende de 10 mots au plus, lieu et prestation ; 1 grande + 2 petites, ou 1 + 4.
- **Fonds** : sable ou ivoire (cadres blancs à liseré ivoire) ; mocha (légendes ivoire chaud).
- **Téléphone** : photos l’une sous l’autre, la grande en premier (16:9 puis 4:5) ; dès 900 px, mosaïque 2 colonnes.
- **Accessibilité** : `figure` + `figcaption` ; texte alternatif qui dit ce qu’on voit ; jamais de texte incrusté. Les cadres de l’aperçu sont des emplacements, pas des photos.

```html
<section class="bloc b14 f-sable" aria-labelledby="b14-t">
  <div class="w">
    <h2 id="b14-t">Sur le <span class="accent">terrain</span></h2>
    <div class="b14-g">
      <figure class="b14-f b14-1">
        <div class="b14-img"><span>photo 16:9</span></div>
        <figcaption>Journée IA dans un atelier de menuiserie, Rhône.</figcaption>
      </figure>
      <figure class="b14-f">
        <div class="b14-img"><span>photo 4:5</span></div>
        <figcaption>Formation d’une équipe commerciale, Lyon.</figcaption>
      </figure>
      <figure class="b14-f">
        <div class="b14-img"><span>photo 4:5</span></div>
        <figcaption>Coaching en visio.</figcaption>
      </figure>
    </div>
  </div>
</section>
```

```css
.b14-g {
  display: grid;
  gap: 16px;
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
}
@media (min-width: 900px) {
  .b14-g {
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  }
  .b14-1 {
    grid-row: span 2;
  }
}
.b14-f {
  margin: 0;
}
.b14-img {
  aspect-ratio: 4 / 5;
  overflow: hidden;
  border-radius: 28px;
  border: 5px solid var(--color-mocha-fg);
  box-shadow: 0 22px 40px -24px rgb(30 6 0 / 0.6);
  display: grid;
  place-items: center;
  background: linear-gradient(170deg, var(--color-sand-deep), var(--color-terracotta-soft));
}
.b14-1 .b14-img {
  aspect-ratio: 16 / 9;
}
@media (min-width: 900px) {
  .b14-f:not(.b14-1) .b14-img {
    aspect-ratio: 16 / 10;
  }
  .b14-1 .b14-img {
    aspect-ratio: auto;
    height: calc(100% - 2.5rem);
  }
}
.b14-img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.b14-img span {
  font-weight: 800;
  color: var(--color-fg-soft);
  border: 2px dashed currentColor;
  border-radius: 999px;
  padding: 0.2rem 0.9rem;
}
.b14-f figcaption {
  margin-top: 0.6rem;
  font-size: 0.9375rem;
  font-weight: 600;
}
```

### B15. Bandeau d’appel (carte inclinée) · existe : hub, « Rejoindre le réseau »

![B15. Bandeau d’appel (carte inclinée)](apercus/b15.webp)

- **Remplace** : un bloc d’appel gris et droit ; « n’hésitez pas à nous contacter ».
- **Contenu maximal** : H2 de 4 mots ; une phrase de 30 mots au plus ; 1 bouton ; 1 cachet de 6 mots au plus. Une seule fois par page (D16).
- **Fonds** : la carte est safran ; la section autour est ivoire ou sable, jamais mocha (la carte doit trancher sur un fond clair).
- **Téléphone** : inclinaison ramenée à −1,5°, bouton pleine largeur, cachet remonté dans le coin.
- **Accessibilité** : le cachet doublé est `aria-hidden` si le texte le redit ; encre sur safran 10,3:1 ; accent brique foncé sur safran 4,50:1, titres seulement.

```html
<section class="bloc b15" aria-labelledby="b15-t">
  <div class="w">
    <div class="b15-c">
      <span class="b15-stk" aria-hidden="true">Vous présentez, nous réalisons</span>
      <h2 id="b15-t">Rejoindre le <span class="accent">réseau</span></h2>
      <p>
        Vous connaissez des dirigeants de TPE ou de PME ? Faites les présentations :
        <span class="nw">Axion-IA.com</span> établit le devis et réalise la mission.
      </p>
      <a class="btn" href="/fr/devenir-commercial-ia"
        >Rejoindre le réseau <svg viewBox="0 0 20 20" aria-hidden="true"><use href="#fleche" /></svg
      ></a>
    </div>
  </div>
</section>
```

```css
.b15 {
  overflow: clip;
}
.b15-c {
  position: relative;
  display: grid;
  gap: 1.25rem;
  max-width: 1180px;
  margin-inline: auto;
  padding: clamp(1.5rem, 1rem + 3vw, 4rem);
  border-radius: 40px;
  background: var(--color-pep-safran);
  color: var(--color-ink);
  rotate: -2deg;
  box-shadow: 0 30px 50px -30px rgb(120 60 0 / 0.55);
}
.b15-c h2 {
  font-size: clamp(2.2rem, 1.3rem + 4.5vw, 5rem);
}
.b15-c .accent {
  color: var(--color-terracotta-deep);
}
.b15-c p {
  max-width: 46ch;
  font-size: clamp(1.15rem, 1rem + 0.6vw, 1.5rem);
  line-height: 1.4;
  font-weight: 600;
}
.b15-c .btn {
  width: fit-content;
  background: var(--color-ink);
  color: var(--color-paper);
}
.b15-c .btn:hover {
  background: var(--color-terracotta-deep);
}
.b15-stk {
  position: absolute;
  right: clamp(-0.5rem, -1vw, 0rem);
  top: -2.2rem;
  width: clamp(104px, 18vw, 150px);
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  padding: 0.6rem;
  border-radius: 50%;
  border: 3px solid var(--color-mocha-fg);
  background: var(--color-pep-framboise);
  color: var(--color-paper);
  text-align: center;
  font-weight: 800;
  font-size: clamp(0.8125rem, 1.2vw, 1rem);
  line-height: 1.15;
  rotate: 12deg;
  box-shadow: 0 14px 22px -12px rgb(60 0 20 / 0.6);
}
@media (max-width: 599px) {
  .b15-c {
    rotate: -1.5deg;
    padding-top: 4.5rem;
  }
  .b15-stk {
    top: -2.6rem;
    right: 0.4rem;
  }
  .b15-c .btn {
    width: 100%;
  }
}
```

### B16. Liste à coches illustrée · [À VALIDER]

![B16. Liste à coches illustrée](apercus/b16.webp)

- **Remplace** : une énumération dans une phrase ; « ce qui est compris » en paragraphe ; une liste à puces grise.
- **Contenu maximal** : 3 à 8 lignes, 10 mots au plus chacune ; un pictogramme de tête (64 px) sur une tuile à soleil ; un titre de 4 mots.
- **Fonds** : ivoire ou sable (lignes blanches, coches safran à trait encre) ; mocha (lignes mocha doux).
- **Téléphone** : tuile illustrée au-dessus, une ligne par coche ; dès 900 px, tuile à gauche et liste en 2 colonnes.
- **Accessibilité** : vraie liste `<ul>` ; coche décorative ; si la liste dit ce qui est inclus, le titre le dit en toutes lettres.

```html
<section class="bloc b16" aria-labelledby="b16-t">
  <div class="w b16-g">
    <div class="b16-ill" aria-hidden="true">
      <span class="b16-sun"></span><svg viewBox="0 0 24 24"><use href="#ico-jour" /></svg>
    </div>
    <div>
      <h2 id="b16-t">Ce qui est <span class="accent">compris</span></h2>
      <ul class="b16-l">
        <li>Une journée dans vos locaux</li>
        <li>Un entretien avec chaque équipe</li>
        <li>Les gains chiffrés, tâche par tâche</li>
        <li>Un rapport écrit, à garder</li>
        <li>Un plan par ordre de priorité</li>
        <li>Un appel de suivi</li>
      </ul>
    </div>
  </div>
</section>
```

```css
.b16-g {
  display: grid;
  gap: 1.5rem;
  align-items: center;
}
@media (min-width: 900px) {
  .b16-g {
    grid-template-columns: minmax(0, 4fr) minmax(0, 8fr);
    gap: 2.5rem;
  }
}
.b16-ill {
  position: relative;
  overflow: hidden;
  isolation: isolate;
  aspect-ratio: 1;
  max-width: 320px;
  border-radius: 36px;
  display: grid;
  place-items: center;
  background: var(--grad-vedette);
  color: var(--color-paper);
}
.b16-sun {
  position: absolute;
  z-index: -1;
  right: -20%;
  top: -20%;
  width: 80%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(
    circle at 38% 36%,
    var(--color-pep-jaune-clair) 0%,
    var(--color-pep-safran) 24%,
    var(--color-pep-braise) 62%,
    rgb(255 90 31 / 0) 74%
  );
}
.b16-ill svg {
  width: 40%;
  height: 40%;
  fill: none;
}
.b16-l {
  list-style: none;
  margin: 1.5rem 0 0;
  padding: 0;
  display: grid;
  gap: 10px;
}
@media (min-width: 900px) {
  .b16-l {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.b16-l li {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  min-height: 60px;
  padding: 0.6rem 1rem 0.6rem 0.7rem;
  border-radius: 20px;
  background: var(--b-carte);
  color: var(--b-carte-txt);
  font-weight: 700;
  line-height: 1.3;
}
.b16-l li::before {
  content: "";
  flex: none;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--color-pep-safran)
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2314100e' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m5 12.5 4.5 4.5L19 7.5'/%3E%3C/svg%3E")
    center / 22px no-repeat;
}
```

### B17. Tableau de prix ou d’offre lisible · [À VALIDER]

![B17. Tableau de prix ou d’offre lisible](apercus/b17.webp)

- **Remplace** : des prix dans le texte ; un tableau de 12 lignes ; « contactez-nous pour un devis » sans repère.
- **Contenu maximal** : 2 à 3 offres (4 au plus) ; nom de 2 mots ; « pour qui » en 8 mots ; prix tiré de `pricing.ts`, jamais écrit à la main, HT avec la TVA dite ; 3 à 5 lignes « compris » ; une seule offre mise en avant, un seul bouton (V12), les autres en lien.
- **Fonds** : sable ou ivoire seulement (cartes blanches, offre mise en avant en dégradé vedette).
- **Téléphone** : cartes l’une sous l’autre, offre mise en avant en premier ; dès 900 px, côte à côte. Au-delà de 5 lignes de comparaison : un vrai `<table>` défilant, `tabindex="0"` sur la zone.
- **Accessibilité** : chaque carte est un `article` titré ; le prix est du texte (« à partir de … € HT ») ; aucune information portée par la seule couleur.

```html
<section class="bloc b17 f-sable" aria-labelledby="b17-t">
  <div class="w">
    <h2 id="b17-t">Nos <span class="accent">offres</span></h2>
    <div class="b17-g">
      <article class="b17-c b17-v">
        <p class="b17-pil">La porte d’entrée</p>
        <h3>Journée IA</h3>
        <p class="b17-q">Pour savoir par où commencer.</p>
        <p class="b17-px"><span>à partir de</span> <b>[prix]</b> € HT</p>
        <ul>
          <li>Une journée sur place</li>
          <li>Les gains chiffrés</li>
          <li>Un rapport écrit</li>
        </ul>
        <a class="btn btn-p" href="/fr/journee-ia">Réserver la Journée IA</a>
      </article>
      <article class="b17-c">
        <h3>Formation</h3>
        <p class="b17-q">Pour former vos équipes sur vos cas.</p>
        <p class="b17-px"><span>à partir de</span> <b>[prix]</b> € HT</p>
        <ul>
          <li>Sur vos propres outils</li>
          <li>En groupe ou en tête à tête</li>
          <li>Attestation remise</li>
        </ul>
        <a class="b17-l" href="/fr/formations">Voir les formations</a>
      </article>
      <article class="b17-c">
        <h3>Intégration</h3>
        <p class="b17-q">Pour brancher l’IA dans vos logiciels.</p>
        <p class="b17-px"><span>sur</span> <b>devis</b></p>
        <ul>
          <li>Étude de vos outils</li>
          <li>Installation et essais</li>
          <li>Suivi après la mise en route</li>
        </ul>
        <a class="b17-l" href="/fr/implementation">Voir l’intégration</a>
      </article>
    </div>
    <p class="b17-tva">
      Prix hors taxes ; la TVA s’ajoute au taux en vigueur. [prix] : valeur de
      <code>pricing.ts</code>.
    </p>
  </div>
</section>
```

```css
.b17-g {
  display: grid;
  gap: 16px;
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
}
@media (min-width: 900px) {
  .b17-g {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: start;
  }
}
.b17-c {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.6rem;
  padding: clamp(1.25rem, 1rem + 1.5vw, 2rem);
  border-radius: 32px;
  background: var(--color-paper);
  color: var(--color-fg);
  --coche: var(--color-terracotta);
}
.b17-v {
  background: var(--grad-vedette);
  color: var(--color-paper);
  --coche: var(--color-pep-safran);
  box-shadow: 0 28px 50px -24px rgb(140 48 16 / 0.6);
}
.b17-v .btn-p {
  background: var(--color-mocha-fg);
  color: var(--color-terracotta-deep);
}
.b17-pil {
  background: var(--color-pep-safran);
  color: var(--color-ink);
  font-weight: 800;
  font-size: 0.9375rem;
  border-radius: 999px;
  padding: 0.2rem 0.85rem;
  rotate: -3deg;
}
.b17-c h3 {
  font-size: clamp(1.6rem, 1.2rem + 1.5vw, 2.4rem);
  letter-spacing: -0.04em;
}
.b17-q {
  font-weight: 600;
}
.b17-px {
  margin-top: 0.4rem;
  font-weight: 700;
}
.b17-px span {
  font-size: 0.9375rem;
}
.b17-px b {
  font-size: clamp(2.2rem, 1.6rem + 2.5vw, 3.5rem);
  font-weight: 800;
  letter-spacing: -0.05em;
  line-height: 1;
}
.b17-c ul {
  list-style: none;
  margin: 0.4rem 0 0.6rem;
  padding: 0;
  display: grid;
  gap: 0.5rem;
}
.b17-c li {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}
.b17-c li::before {
  content: "";
  flex: none;
  width: 1.25rem;
  height: 1.25rem;
  background: var(--coche);
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m5 12.5 4.5 4.5L19 7.5'/%3E%3C/svg%3E")
    center / contain no-repeat;
}
.b17-l {
  margin-top: auto;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 800;
  color: var(--color-terracotta-deep);
  text-decoration-thickness: 3px;
  text-underline-offset: 5px;
}
.b17-tva {
  margin-top: 1rem;
  font-size: 0.9375rem;
}
```

### B18. « Pour qui / pas pour qui » · [À VALIDER]

![B18. « Pour qui / pas pour qui »](apercus/b18.webp)

- **Remplace** : « notre offre s’adresse à toutes les entreprises » ; les conditions cachées dans un paragraphe.
- **Contenu maximal** : 2 cartes, 3 à 5 lignes chacune, 10 mots au plus ; la carte « pour vous » d’abord ; ton franc, jamais de reproche.
- **Fonds** : ivoire ou sable (« pour vous » en pêche, « pas pour vous » en blanc) ; mocha (« pour vous » ivoire chaud, « pas pour vous » mocha doux).
- **Téléphone** : cartes l’une sous l’autre ; dès 900 px, côte à côte, la première plus large (7/5).
- **Accessibilité** : deux listes titrées en texte ; coche et croix de formes différentes, décoratives ; le titre de chaque carte porte le sens.

```html
<section class="bloc b18" aria-labelledby="b18-t">
  <div class="w">
    <h2 id="b18-t">Est-ce pour <span class="accent">vous</span> ?</h2>
    <div class="b18-g">
      <div class="b18-c b18-oui">
        <h3>Pour vous si…</h3>
        <ul>
          <li>Vous dirigez une organisation</li>
          <li>Vos équipes passent des heures sur l’administratif</li>
          <li>Vous voulez des gains chiffrés avant de dépenser</li>
        </ul>
      </div>
      <div class="b18-c b18-non">
        <h3>Pas pour vous si…</h3>
        <ul>
          <li>Vous cherchez un logiciel sans accompagnement</li>
          <li>Vous voulez tout automatiser en une semaine</li>
        </ul>
      </div>
    </div>
  </div>
</section>
```

```css
.b18-g {
  display: grid;
  gap: 16px;
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
}
@media (min-width: 900px) {
  .b18-g {
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
    align-items: start;
  }
}
.b18-c {
  border-radius: 32px;
  padding: clamp(1.25rem, 1rem + 1.5vw, 2rem);
}
.b18-c h3 {
  font-size: clamp(1.4rem, 1.1rem + 1.2vw, 2rem);
  letter-spacing: -0.03em;
}
.b18-oui {
  background: var(--color-terracotta-soft);
  color: var(--color-fg);
  --mk: var(--color-terracotta-deep);
  --ic: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m5 12.5 4.5 4.5L19 7.5'/%3E%3C/svg%3E");
}
.b18-non {
  background: var(--color-paper);
  color: var(--color-fg);
  --mk: var(--color-fg-soft);
  --ic: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='3' stroke-linecap='round'%3E%3Cpath d='M7 7l10 10M17 7 7 17'/%3E%3C/svg%3E");
}
:is(.f-mocha, .f-encre) .b18-oui {
  background: var(--color-mocha-fg);
}
:is(.f-mocha, .f-encre) .b18-non {
  background: var(--color-mocha-soft);
  color: var(--color-mocha-fg);
  --mk: var(--color-mocha-fg-muted);
}
.b18-c ul {
  list-style: none;
  margin: 1rem 0 0;
  padding: 0;
  display: grid;
  gap: 0.7rem;
  font-weight: 700;
  line-height: 1.3;
  font-size: clamp(1.0625rem, 1rem + 0.3vw, 1.25rem);
}
.b18-c li {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
}
.b18-c li::before {
  content: "";
  flex: none;
  width: 1.5rem;
  height: 1.5rem;
  background: var(--mk);
  mask: var(--ic) center / contain no-repeat;
}
```

### B19. Portrait du dirigeant (« Qui dirige ») · existe : hub, « Qui dirige » (ajouté : bloc utile absent de la liste)

![B19. Portrait du dirigeant (« Qui dirige »)](apercus/b19.webp)

- **Remplace** : « notre fondateur, fort de trente ans d’expérience… » en paragraphe ; la page « à propos » sans visage.
- **Contenu maximal** : un portrait de la banque officielle du fondateur (§ 10 ; jamais deux fois le même sur une page) ; nom, fonction, une ligne forte de 20 mots, une phrase de 30 mots ; 1 bouton + 2 liens (V12).
- **Fonds** : aplat brique seulement (texte blanc 5,81:1, accent jaune clair sur le titre).
- **Téléphone** : portrait centré au-dessus, qui déborde sur la section précédente (−4,5 rem) ; texte dessous.
- **Accessibilité** : le portrait a un texte alternatif (« Williams Jullin, fondateur d’Axion-IA.com ») ; la pilule « Fondateur » est doublée par le texte, donc `aria-hidden`. Dans l’aperçu, une silhouette tient la place de la photo.

```html
<section class="bloc b19 f-aplat" aria-labelledby="b19-t">
  <div class="w b19-g">
    <div class="b19-vis">
      <span class="b19-sun" aria-hidden="true"></span>
      <div class="b19-p">
        <svg
          class="sil"
          viewBox="0 0 200 250"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
        >
          <use href="#m2" /></svg
        ><!-- en production : <img alt="Williams Jullin, fondateur" …> -->
      </div>
      <span class="b19-pil" aria-hidden="true">Fondateur</span>
    </div>
    <div>
      <h2 id="b19-t">Qui <span class="accent">dirige</span></h2>
      <p class="b19-nom">Williams Jullin</p>
      <p class="b19-fn">Fondateur et dirigeant d’<span class="nw">Axion-IA.com</span></p>
      <p class="b19-l1">
        Plus de trente ans de direction d’entreprises ; l’IA appliquée à l’entreprise, à plein
        temps.
      </p>
      <div class="btns">
        <a class="btn btn-p" href="/fr/equipe/williams">Voir sa page</a>
        <a class="b19-a" href="https://www.linkedin.com/in/williamsjullin/">Sur LinkedIn</a>
      </div>
    </div>
  </div>
</section>
```

```css
.b19 {
  overflow-x: clip;
}
.b19-g {
  display: grid;
  gap: 2rem;
}
@media (min-width: 900px) {
  .b19-g {
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    align-items: center;
    gap: 3rem;
  }
}
.b19-vis {
  position: relative;
  width: min(84%, 340px);
  justify-self: center;
}
.b19-sun {
  position: absolute;
  z-index: -1;
  right: -24%;
  top: 12%;
  width: 88%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(
    circle at 38% 36%,
    var(--color-pep-jaune-clair) 0%,
    var(--color-pep-safran) 24%,
    var(--color-pep-braise) 62%,
    rgb(255 90 31 / 0) 74%
  );
}
.b19-p {
  position: relative;
  aspect-ratio: 4 / 5;
  overflow: hidden;
  border-radius: 999px 999px 36px 36px;
  border: 6px solid var(--color-mocha-fg);
  background: var(--color-sand);
  box-shadow: 0 36px 50px -26px rgb(30 6 0 / 0.8);
}
.b19-p img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 20%;
}
.b19-pil {
  position: absolute;
  left: -8%;
  bottom: 6%;
  background: var(--color-ink);
  color: var(--color-mocha-fg);
  font-weight: 800;
  font-size: 0.9375rem;
  border: 2px solid var(--color-pep-safran);
  border-radius: 999px;
  padding: 0.5rem 1.1rem;
  rotate: -8deg;
}
.b19-nom {
  margin-top: 1.25rem;
  font-size: clamp(2rem, 1.4rem + 2.4vw, 3.25rem);
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1;
}
.b19-fn {
  margin-top: 0.35rem;
  font-size: 1.25rem;
  font-weight: 700;
  color: #ffe3c9;
}
.b19-l1 {
  margin-top: 1.25rem;
  max-width: 32ch;
  font-size: clamp(1.25rem, 1.05rem + 0.9vw, 1.75rem);
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.3;
}
.b19 .btns {
  margin-top: 1.75rem;
  align-items: center;
}
.b19-a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding-inline: 0.5rem;
  font-weight: 800;
  color: var(--color-paper);
  text-decoration-thickness: 3px;
  text-underline-offset: 5px;
}
```

### B20. Note discrète (statut, transparence) · existe : hub, note de transparence et ligne de statut du pied (ajouté : obligatoire une fois par page)

![B20. Note discrète (statut, transparence)](apercus/b20.webp)

- **Remplace** : les mentions de statut répétées dans le texte ; les avertissements en gras au milieu de la page.
- **Contenu maximal** : 1 à 2 phrases, 40 mots au plus : la phrase de statut du § 2, et la note de transparence s’il y a lieu. Une fois par page, en bas, avant le pied.
- **Fonds** : sable ou ivoire seulement ; texte secondaire `#524b41` (7,12:1 sur sable, 8,10 sur ivoire), 15 px au moins.
- **Téléphone** : pleine largeur, 62 caractères de large au plus.
- **Accessibilité** : `aside` nommé ; aucune icône d’alerte ; c’est une information, pas un avertissement.

```html
<aside class="bloc b20 f-sable" aria-label="Statut et transparence">
  <div class="w">
    <p>
      Les collaborateurs d’<span class="nw">Axion-IA.com</span> exercent sous leur propre statut
      professionnel.
    </p>
  </div>
</aside>
```

```css
.b20 {
  padding-block: 1.5rem;
}
.b20 p {
  max-width: 62ch;
  font-size: 0.9375rem;
  line-height: 1.5;
  color: var(--b-txt2);
}
```

### Quel contenu, quel bloc

Avant d'écrire un paragraphe, chercher ici la forme qui le remplace.

| Ce qu'on veut dire                                            | Bloc                                            | À ne pas faire                           |
| ------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------- |
| La promesse de la page                                        | B1                                              | un héros blanc à trois paragraphes       |
| Ce que c'est, en une phrase (pour Google et les IA)           | B2 (réponse courte)                             | une introduction de 120 mots             |
| Les services d'un coup d'œil                                  | B2 (pastilles) ou B10                           | une liste de liens en texte              |
| Un chiffre                                                    | B3 en une tuile, ou un cachet D10 sur un visuel | un chiffre dans une phrase               |
| Trois ou quatre chiffres                                      | B3                                              | deux chiffres (prendre B5)               |
| Une procédure, « comment ça se passe »                        | B4 ; si plusieurs acteurs, B13                  | « d'abord…, puis…, enfin… »              |
| Un argument (ce que l'on gagne, ce qui change)                | B5                                              | « grâce à nous, vous… »                  |
| Un choix entre deux ou trois options                          | B6 ; des prix, B17                              | « contrairement à… »                     |
| Une histoire, des dates                                       | B7                                              | un historique en paragraphes             |
| Une preuve (avis, témoignage, citation)                       | B8                                              | « nos clients sont satisfaits »          |
| Des personnes                                                 | B9 ; le dirigeant, B19                          | une liste de noms                        |
| Une liste de 3 à 4 sujets qui ont chacun leur page            | B10                                             | quatre H3 suivis de texte                |
| Une liste courte (3 à 8 lignes) : inclus, prérequis, critères | B16                                             | une liste à puces grise                  |
| Des lieux                                                     | B11                                             | des villes en texte seul                 |
| Qui fait quoi                                                 | B13                                             | un organigramme écrit                    |
| La preuve qu'on est sur le terrain                            | B14                                             | une photo de banque d'images             |
| L'appel à agir, une fois                                      | B15                                             | « n'hésitez pas à nous contacter »       |
| Des prix, des offres                                          | B17                                             | des prix dans le texte                   |
| À qui ça s'adresse, et à qui non                              | B18                                             | « pour toutes les entreprises »          |
| Des détails utiles au référencement, une définition longue    | B12 (repliable)                                 | une FAQ dépliée                          |
| Le statut des collaborateurs, une transparence                | B20                                             | une mention répétée au milieu de la page |

### Recettes de pages

Chaque recette donne la suite des blocs **écran par écran**, le fond (les fonds alternent, V5) et les détails du § 8 permis. Les blocs entre parenthèses sont facultatifs. Le nombre de mots est celui du texte **visible**, hors contenu replié (V10).

**Page de service** (Journée IA, Formation, Intégration, Coaching) : environ 1 200 mots.

| Écran | Bloc                   | Fond                  | Détails permis       |
| ----- | ---------------------- | --------------------- | -------------------- |
| 1     | B1 + B2                | ivoire + aplat brique | D1, D3, D6, D10, D14 |
| 2     | B18                    | sable                 | D12                  |
| 3     | B5                     | ivoire                | D17                  |
| 4     | B4                     | mocha                 | D18                  |
| 5     | B16                    | ivoire                | D13                  |
| 6     | (B3)                   | encre                 | D14                  |
| 7     | B17                    | sable                 | D12, D17             |
| 8     | B8 (si 3 avis validés) | pêche                 | ruban de B8          |
| 9     | B12                    | sable                 | D22                  |
| 10    | B15                    | ivoire                | D10, D16             |
| 11    | B20                    | sable                 | aucun                |

**Page de ville** (« Formation IA à Lyon ») : environ 900 mots. Le nom de la ville est dans le H1 ; le cachet de B1 dit le nombre de collaborateurs de la ville ou du département.

| Écran | Bloc                                               | Fond                  | Détails permis  |
| ----- | -------------------------------------------------- | --------------------- | --------------- |
| 1     | B1 + B2                                            | ivoire + aplat brique | D1, D3, D6, D10 |
| 2     | B11 (carte de la région)                           | encre                 | D14, D20, D22   |
| 3     | B9 (personnes de la ville)                         | ivoire                | D5, D7          |
| 4     | B10                                                | sable                 | D13             |
| 5     | (B14, seulement avec de vraies photos de la ville) | ivoire                | D5              |
| 6     | B4                                                 | mocha                 | D18             |
| 7     | (B8)                                               | pêche                 | ruban de B8     |
| 8     | B12 (questions locales)                            | ivoire                | D22             |
| 9     | B15                                                | sable                 | D10, D16        |
| 10    | B20                                                | ivoire                | aucun           |

**Page de métier ou de secteur** (« L'IA pour le BTP ») : environ 1 000 mots.

| Écran | Bloc                              | Fond                  | Détails permis  |
| ----- | --------------------------------- | --------------------- | --------------- |
| 1     | B1 + B2                           | ivoire + aplat brique | D1, D3, D6, D10 |
| 2     | B5 (les tâches du métier)         | sable                 | D17             |
| 3     | B16 (ce que l'IA fait pour lui)   | ivoire                | D13             |
| 4     | (B3, chiffres sourcés du secteur) | encre                 | D14             |
| 5     | B6                                | sable                 | D12, D17        |
| 6     | B13                               | mocha                 | D19             |
| 7     | (B8, avis du secteur)             | pêche                 | ruban de B8     |
| 8     | B12                               | ivoire                | D22             |
| 9     | B15                               | sable                 | D10, D16        |
| 10    | B20                               | ivoire                | aucun           |

**Article de blog** : le squelette de `docs/design/gabarits-articles/PLAN.md` (§ 4) ne bouge pas ; les blocs y prennent leur place sans changer l'ordre du DOM ni le JSON-LD.

| Partie du PLAN                                     | Bloc                                                                                                                                                                                                                       | Fond, détails                             |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| En-tête (fil, H1, chapô, une ligne de métadonnées) | en-tête sobre, **pas B1** : pas d'aplat débordant sur un article                                                                                                                                                           | ivoire ; D3 sur le H1                     |
| Réponse directe (`AnswerCard`)                     | B2 sans pastilles ; la carte du PLAN est une **exception justifiée** à V9 (« ni encadrée »)                                                                                                                                | ivoire                                    |
| Corps (`prose-axionia`, 68 caractères)             | encarts **dans la colonne** : B3 (`BandeauDonnees`), B4 (`ArticleEtapes`), B6 ou vrai `<table>` (`TableauDefilant`), B7 (frise d'une étude de cas), B8 citation seule (`ArticleExpertQuote`), B16 (« Avant de commencer ») | un encart tous les 300 mots environ ; D18 |
| FAQ                                                | B12                                                                                                                                                                                                                        | sable ; D22                               |
| Carte auteur                                       | portrait officiel n° 15 du fondateur (§ 10), ou la personne qui signe                                                                                                                                                      | ivoire                                    |
| Encart d'action de fin                             | B15 (une fois) ; l'encart du milieu (`CtaMilieu`) reste un bandeau simple, sans inclinaison                                                                                                                                | ivoire ; D10, D16                         |

Mots : le corps suit la longueur de son gabarit (PLAN) ; hors corps, 250 mots visibles au plus. Les paragraphes du corps gardent V1 (40 mots au plus).

**Page d'atterrissage** (campagne, publicité) : environ 500 mots, un seul objectif, le même bouton principal partout.

| Écran | Bloc                     | Fond                  | Détails permis  |
| ----- | ------------------------ | --------------------- | --------------- |
| 1     | B1 + B2 (sans pastilles) | ivoire + aplat brique | D1, D3, D6, D10 |
| 2     | B5                       | sable                 | D17             |
| 3     | B3                       | encre                 | D14             |
| 4     | B8                       | pêche                 | ruban de B8     |
| 5     | B4                       | mocha                 | D18             |
| 6     | B15                      | ivoire                | D10, D16        |
| 7     | B20                      | sable                 | aucun           |

**Page de recrutement** (devenir collaborateur ou collaboratrice) : environ 900 mots. C'est la seule page où le statut se dit en clair (§ 2).

| Écran | Bloc                                 | Fond                  | Détails permis  |
| ----- | ------------------------------------ | --------------------- | --------------- |
| 1     | B1 + B2                              | ivoire + aplat brique | D1, D3, D6, D10 |
| 2     | B13 (vous présentez, nous réalisons) | mocha                 | D19             |
| 3     | B18                                  | ivoire                | D12             |
| 4     | B4 (comment on rejoint)              | sable                 | D18             |
| 5     | B9 (ceux qui sont déjà là)           | ivoire                | D5, D7, D21     |
| 6     | (B8, paroles de collaborateurs)      | pêche                 | ruban de B8     |
| 7     | B12                                  | ivoire                | D22             |
| 8     | B15                                  | sable                 | D10, D16        |
| 9     | B20                                  | ivoire                | aucun           |

**Page « à propos »** : environ 1 000 mots.

| Écran | Bloc                           | Fond                  | Détails permis  |
| ----- | ------------------------------ | --------------------- | --------------- |
| 1     | B1 + B2                        | ivoire + aplat brique | D1, D3, D6, D10 |
| 2     | B7 (l'histoire d'Axion-IA.com) | pêche                 | aucun           |
| 3     | B19                            | aplat brique          | D5, D12, D13    |
| 4     | B3                             | encre                 | D14             |
| 5     | B10                            | ivoire                | D13             |
| 6     | B13, ou la devise D4           | mocha                 | D4 ou D19       |
| 7     | B9                             | ivoire                | D5, D7, D21     |
| 8     | B12                            | sable                 | D22             |
| 9     | B15                            | ivoire                | D10, D16        |
| 10    | B20                            | sable                 | aucun           |

---

## 9. Éléments de base

| Élément                  | Recette (maquette du hub)                                                                                                                                                                                                                                                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Rayons**               | cartes 24 px (28 px dès 768 px, `--r`) ; petites cartes 20 px ; tuiles 32 à 36 px ; questions repliables 26 px (hub) ; carte d'appel 40 px ; pilules et boutons 999 px ; disques 50 %                                                                                                                                  |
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

Espace apporteur : le bouton principal reste safran à texte encre (maquettes validées le 02/01/2027).

---

## 10. Photos et illustrations

- **Photos de personnes** : de vraies personnes, avec leur **accord écrit** ; jamais de photo d'une personne sans accord. Portrait de face ou de trois quarts, regard vers l'objectif, épaules visibles, lumière naturelle chaude, fond simple et clair. Cadrage dans une **arche** (D5), `object-position: 50% 20%`.
- **Traitement des couleurs** : chaud et naturel, sans filtre ; blancs légèrement crème ; aucune dominante froide ou bleue ; pas de noir et blanc. On ne recolore pas une photo, on la pose sur un fond de la charte.
- **Photos de situation** (atelier, formation, bureau) : scènes de travail. Jamais « générée par IA » ; sur la page d’une image de la galerie dont l’origine est prouvée, on écrit « Image créée avec une intelligence artificielle ».
- **Photos du fondateur, Williams Jullin** : uniquement les photos de sa banque officielle, fournies par lui (dépôt interne), **sans aucune mention « Mise en situation »**. **Jamais deux fois la même photo** sur une même page, un même e-mail ou un même document, et on varie d'une page à l'autre. Exception : le **portrait officiel** (photo n° 15, veste beige) pour la signature d'auteur des articles et la fiche Google. Logo jamais incrusté dans la photo (la photo seule, le logo se pose à côté). Règle propre au fondateur : la photo d'un collaborateur peut revenir plusieurs fois sur sa page.
- **Ajouter une photo à la banque du fondateur** : la direction fournit l’image ; on retire logo, bandes et titres par rognage (la photo seule) ; nom `williams-jullin-NN-description-courte.jpg`, avec le numéro suivant de la banque et jamais de nom d’outil dans le nom ; largeur de 1 200 px au moins ; rangée dans la banque ; importée sur le site par la banque d’images (jamais par git) au moment où elle est placée sur une page.
- **Photos à fournir par la direction** (manquent encore) : un portrait de face sur fond uni clair (format 4:5) ; une photo en formation devant un groupe (16:9) ; une photo en visio (16:9) ; une photo en extérieur en ville (16:9). Elles sont rognées puis rangées dans la banque.
- **Interdits** : photos de banque d'images (poignée de main, réunion souriante, mains sur clavier) — **seule exception : les photos Unsplash créditées des articles** (blog, guides, actualités), jamais sur les autres pages ni dans les cartes générées —, 3D isométrique, ampoules, fusées, engrenages, cerveaux en fil de fer, réseaux lumineux, texte incrusté dans l'image (hors titre des images de partage, § 10.5), visages réalistes fabriqués (la règle vise les **personnes inventées** ; elle ne concerne pas la banque du fondateur).
- **Illustrations** : vectorielles, aplats de la charte, formes simples et un peu dessinées à la main ; reprennent les détails D7, D8, D11, D13, D19. 40 % au moins de vide (cartes et pages ; pas les scènes des flyers, § 13.11.5). Aucun bleu.
- **Sans photo** : silhouette (D7) dans une arche, jamais un avatar générique.
- **Formats** : AVIF puis WebP par `next/image` ; 16:9 (héros), 1:1, 4:5 (portrait), 1200 × 630 (partage). Texte alternatif qui dit ce qu'on voit, ou `alt=""` si décoratif.
- **Articles (v3.7)** : les **nouveaux** articles (blog, guides, actualités) reprennent des **photos Unsplash** (décision de la direction du 19/12/2026, elle remplace la règle v3.4 « fin des photos Unsplash »), dans le respect des conditions de l'API Unsplash : image servie depuis l'URL Unsplash, crédit « Photo : Nom sur Unsplash » avec liens sur chaque article (en-tête et corps), texte simple sur une carte déjà cliquable, lien de téléchargement signalé à Unsplash. **L'illustration de rubrique reste le repli** quand aucune photo ne convient, et reste l'image de partage (OG). Choisir des photos sobres et pertinentes : **éviter les photos clichés** (poignée de main, réunion souriante, mains sur clavier) et **les personnes reconnaissables mises en avant** ; au plus 2 photos dans le corps, jamais celle de l'en-tête, jamais la même photo dans deux articles. Texte alternatif **en français**, 125 signes au plus.
- **Style unique des cartes (v3.4, décision de la direction)** : toutes les cartes illustrées (articles, rubriques) suivent la même recette, pour qu'on reconnaisse Axion-IA.com d'un coup d'œil. Les images de partage des pages suivent les quatre familles du § 10.5, dont cette recette est la famille « encre et aplats ».
  - **Fond** encre `#14100e`, avec la **trame de points** (D20) et **deux lueurs** (D14) ;
  - **deux étoiles à 4 branches**, pas une de plus ;
  - **logo** (version rectangle) posé sur une **pilule blanche**, jamais directement sur le fond ;
  - **titre** Manrope 800, **8 mots au plus**, dont **un mot coloré et souligné** (D1) ;
  - **côté droit** en **dégradé de la couleur du rôle** (§ 5.3) ou de la rubrique.
  - Aucun prix, aucun montant. Hors du titre et du logo, le texte reste minimal : une pastille et une phrase courte sont permises (plaquette validée), rien d'autre (règles de § 13.5 sur les images).

#### 10.1 Géométrie d'une carte illustrée (1200 × 675)

- Marge de 50 px ; logo en haut à gauche, à 52 px du haut ; le texte commence sous le logo, après un vide égal à la hauteur du logo (zone de protection, § 3).
- Colonne de texte : 560 px de large au plus, zone sûre 1200 × 630, tout texte et le logo dans la zone 1100 × 560.
- Zone visuelle à droite : x = 690 px, 510 × 675 px (42,5 % de la surface ; 35 % au minimum). Jamais de texte seul.
- Pied : « Axion-IA.com » en Manrope 700, 26 px, gris sur sombre `#b5aa9c`.
- **Logo** : version couleur à pilule blanche (clair), 72 px de haut au moins ; 94 px permis si le titre garde sa place. La version « sombre » (texte blanc et orange) reste permise sur fond encre ; l'usage de l'une ou de l'autre sur une même série doit rester constant. Jamais le logo rond.
- **Titre** : Manrope 800, 8 mots au plus (les signes de ponctuation isolés comptent), taille de 40 à 84 px ajustée pour tenir en trois lignes ; un seul mot d'accent, coloré (couleur « sur sombre » de la touche) et souligné d'un trait de la même couleur.
- **Sous-titre** : Manrope 700, 30 px, gris sur sombre, une ou deux lignes, sans prix ni montant.

#### 10.2 Les quatre motifs d'illustration (zone visuelle)

Chaque carte porte UN motif, dessiné en aplats de la touche (§ 10.3) sur son dégradé 135° (couleur « sur ivoire », aplat à 70 %, première forme). 40 % de vide au moins, jamais de texte, aucun bleu. Le motif dépend du titre : même page, même image ; pages voisines, images différentes.

| Motif  | Détail | Composition                                                                                                                                                                                                             |
| ------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arches | D5     | Trois arches alignées en bas, écart de 18 px, hauteurs 70 %, 100 % et 52 % de la zone (78 % de la hauteur de la carte), couleurs : aplat, première forme, pêche vive ; un disque jaune clair de 90 px en haut à droite. |
| Soleil | D13    | Disque de 62 % de la largeur, dégradé ivoire → jaune clair → safran, halo de la première forme à 35 % ; une arche de l'aplat en pied à gauche, une arche ivoire en pied à droite.                                       |
| Galets | D18    | Cinq disques : aplat (34 % de la largeur), première forme (26 %), pêche vive (22 %), aplat (36 %), jaune clair (12 %).                                                                                                  |
| Vagues | D19    | Quatre bandes arrondies inclinées de −14° : aplat, première forme, pêche vive, ivoire.                                                                                                                                  |

#### 10.3 Table rubrique → touche de couleur (§ 5.2)

| Rubrique              | Touche    | Aplat     | « Sur sombre » (mot d'accent) | « Sur ivoire » | Formes                                 |
| --------------------- | --------- | --------- | ----------------------------- | -------------- | -------------------------------------- |
| générale (par défaut) | brique    | `#b23f16` | `#eb8560`                     | `#b23f16`      | safran `#ffb000`, pêche vive `#ffcfb0` |
| formation, actualité  | framboise | `#ff4f7b` | `#ff4f7b`                     | `#b0174a`      | `#b0174a`, safran                      |
| audit, ressources     | mandarine | `#ff7a1a` | `#ff8a4c`                     | `#b34200`      | brique, jaune clair `#ffd27a`          |
| automatisation        | braise    | `#ff5a1f` | `#ff5a1f`                     | `#b23f16`      | safran, encre                          |
| conseil               | ocre      | `#e5a419` | `#f2c867`                     | `#7d4a0a`      | brique, jaune clair                    |
| métiers, événements   | safran    | `#ffb000` | `#ffb000`                     | `#8c3010`      | brique, jaune clair                    |

Ce tableau vaut pour les **cartes d'articles** seulement. Sur un imprimé, la couleur est celle du § 13.11.3.

Pour une série de cartes sur un même sujet, on peut se limiter à brique, mandarine et safran (famille chaude) afin de garder l'harmonie ; framboise, ocre et braise restent permises. Le vert n'est jamais une touche de rubrique.

#### 10.4 La pastille inclinée

Une pastille SOUS le titre (jamais au-dessus) : un mot, le libellé de la rubrique (« Audit », « Formation », « Conseil », « Métiers », « Ressources », « Actualité »). Fond : l'aplat de la touche. Texte : encre ou ivoire, le meilleur des deux pour un contraste de 4,5:1 au moins. Manrope 800, 27 px, rayon de 999 px, rembourrage de 0,42 fois la taille en hauteur et 0,8 fois en largeur, **inclinaison de −2,5°** (D12). Une seule pastille par carte.

#### 10.5 Les quatre familles d'images (validées par Will le 02/01/2027)

Pour les images de partage et les images de page. Les cartes d'articles gardent la recette ci-dessus (§ 10.1 à 10.4).

| Famille              | Quand (pages)                                                 | Fond et motif                                                                                                                                                                             | Titre et logo                                                                                                                                                                                       | Formats                | Exemple en ligne                                                                                                                                        |
| -------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Arches claires**   | audit, formations, catalogue, cas concrets, blog              | crème rosé ; à droite, grande forme orange brique à bord courbe, arches superposées (framboise, orangé, safran) portant le dessin du sujet, pièce dorée, traits ondulés, pointillés dorés | logo rectangle clair en haut à gauche ; titre très gros et sombre à gauche, mot d'accent en Fraunces italique brique ; `Axion-IA.com` en bas à gauche (en portrait, titre en haut et arches en bas) | large, portrait, 3:2   | `public/images/axion-ia-audit-ia-gains-productivite-rentabilite.webp`                                                                                   |
| **Encre et aplats**  | accueil, équipe, carrières, à propos, presse, tarifs, contact | encre, lueurs, étoiles à 4 branches ; colonnes arrondies, bandes, disques ou aplat de couleur à droite (en carré et portrait, en bas)                                                     | logo rectangle pour fond sombre en haut à gauche ; titre ivoire, un mot coloré et souligné ; pastille possible ; `Axion-IA.com` en bas à gauche                                                     | large, carré, portrait | `/api/og/carte/page/equipe`                                                                                                                             |
| **Carte inclinée**   | La Journée IA, apporteur d'affaires, mise en place, secteurs  | dégradé prune, brun et brique à trame de points ; carte ivoire penchée portant un dessin simple, sur une seconde carte colorée                                                            | logo en haut à gauche ; étiquette jaune inclinée, titre ivoire avec mot en Fraunces italique, trait, phrase courte ; `Axion-IA.com`. En large, carte à droite ou à gauche ; en carré, carte en bas  | large, carré           | `public/images/axion-ia-devenir-apporteur-affaires-banniere.webp`                                                                                       |
| **Photo et bandeau** | automatisations, coaching                                     | scène de travail en photo, pleine image, sans autre motif                                                                                                                                 | titre court sur un bandeau ou un cartouche ivoire à filet brique, un mot en brique ; logo rectangle sur pastille claire en haut à gauche ; `Axion-IA.com`                                           | large                  | `public/images/axion-ia-compte-rendu-reunion-ecrit-automatiquement-equipe-bureau-banniere.webp` (gabarit antérieur : logo au centre et en bas à gauche) |

Les pages d'affiches montrent les vraies affiches (§ 13.11 et 13.12), hors de ces quatre familles.

**Règles communes**

- Éviter deux fois la même famille côte à côte.
- Harmonie : Manrope (et Fraunces italique pour le mot d'accent), couleurs de la charte, logo rectangle, orange brique présent partout, signature `Axion-IA.com`.
- Image large : 1200 × 630, zone sûre 1100 × 560 ; JPEG ou PNG de moins de 300 Ko.
- **On ajoute seulement** : aucune image déjà en ligne n'est remplacée, renommée ni retirée.
- Chaque image a son texte alternatif et sa légende propres.
- Pour `og:image`, préférer une image sans texte ; la version avec titre sert aux réseaux et aux messageries.
- Image faite avec une IA : crédit « Axion-IA.com », sans licence ni titulaire.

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

Chaque support a sa mini-grille. Ce qui est marqué **[À VALIDER]** est une proposition tirée de la maquette du hub, faute de source existante (liste au § 21).

### 13.1 Pages du site

- **Mobile d’abord** : on dessine et on écrit d’abord pour le téléphone, puis on élargit. Rien d’essentiel n’existe seulement sur grand écran.
- **Format** : parfait à toute largeur de 320 px à 2560 px. Contrôle par captures à 320, 360, 390, 768, 1024, 1280, 1440, 1920 et 2560 px de large. Largeur de contenu 1320 px (1520 px dès 1600 px), centrée.
- **Ordinateurs portables de 13 à 14 pouces** : contrôle à 1366 × 768, 1440 × 900 et 1536 × 864. Titre, réponse et bouton principal visibles sans faire défiler ; rien de coupé en hauteur.
- **Écrans de 15 à 17 pouces** : contrôle à 1600 × 900 et 1920 × 1080. Le contenu occupe l’écran sans grand vide ; aucune image agrandie au-delà de sa taille.
- **Très grands écrans (2560 px et plus)** : contenu centré, lignes de lecture bornées (62 caractères au plus), aplats de fond d’un bord à l’autre.
- **Partout** : aucun débordement horizontal ; cibles tactiles de 44 px au moins ; rien de coupé en paysage sur téléphone ; texte agrandi à 200 % sans perte.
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

**Version plus légère, à compter de la mise en ligne de la PR #5671.** Pour les e-mails du site, elle remplace ci-dessus les lignes « Fonds » et « Logo », et les tailles du titre et du bouton. Code : `src/lib/email/v2027/`.

- **Fond** : blanc, sans carte, sans barre en haut ; ni fond ivoire, ni bloc encadré, ni bandeau coloré.
- **Logo** : 120 px de large, aligné à gauche. Pied inchangé dans son contenu, précédé d'un filet de 1 px.
- **Titre** : 24 px en 800 (22 px sur petit téléphone). Corps 16 px.
- **Surtitre** : une petite ligne brique au-dessus du titre, sans pastille.
- **Récapitulatif** : sans cadre ; une seule information en grand (36 px en 800, brique ; 30 px sur petit téléphone), sous son libellé : le montant (facturation), l'heure ou la date (rendez-vous), les dates (formation). Les autres lignes en petit, « clé : valeur ».
- **Bouton** : un seul bouton plein `#b23f16`, texte blanc, 52 px de haut, en pilule, aligné à gauche, pleine largeur au téléphone. Le lien vers l'espace est un simple lien souligné.
- **Étapes, signature, bandeau, note de sécurité** : texte courant ; numéros d'étape en brique sans disque ; aucun trait latéral.

### 13.3 PDF : guides, livrets, contrats, attestations

- **Format** : A4 portrait (210 × 297 mm) ; présentations en A4 paysage.
- **Marges** : 18 mm (écran) ; 20 mm en version impression, dont 5 mm de sécurité.
- **Couverture** : mocha avec halo brique, logo pour fond sombre, titre ivoire chaud en Manrope 800 avec un mot en Fraunces italique corail (D3).
- **Pages intérieures** : ivoire ; encadrés sable ou pêche à liseré brique de 4 px ; aucun encadré bleu (le `#E8F0FA` / `#1F5FA8` du plan « PDF 2027 » est remplacé).
- **Texte** : corps 10,5 pt au moins, légendes 8 pt au moins, titres en 800.
- **Logo** : couverture et en-tête ; pied « Axion-IA.com · AXION IA SAS · Page X/Y ».
- **Documents réglementaires** (conventions, attestations, certificats de réalisation) : un gabarit dédié par type, mentions légales exactes, polices embarquées, PDF/A-1b pour l'archivage, filigrane « COPIE » si c'est une copie, QR de vérification. Les pièces au nouveau dessin (devis, facture, avoir, puis attestation et certificat) : bandeau brique, couleurs de la palette vive (§ 5), une pièce dont on est fier ; les règles de lisibilité (contraste, aucun bleu, pas de texte justifié) restent entières.
- **Couleurs dans le code** : `@react-pdf/renderer` ne lit pas les variables CSS. Les couleurs viennent d'**un seul module** miroir des jetons, avec un test de parité (modèle : `src/lib/brand/couleurs-marque.ts`).
- **Supports de formation** : support participant (remis en fin de session), fiches de prompts par profil (1 page recto), attestation et certificat ; livret participant imprimable A4 ; fiche mémo A4 recto verso.
- **Version impression** : CMJN, profil Fogra39 ; fond perdu de 3 mm ; aplats sombres réservés à la couverture ; noir de texte `#1a1815` (jamais un aplat d'encre sur une page intérieure).
- **Mini-grille** : aucun bleu ; « Axion-IA.com » partout sauf la raison sociale ; pagination ; contraste 4,5:1 ; impression testée en niveaux de gris.

### 13.4 Documents commerciaux : devis, présentations

- **Devis** : A4 portrait, gabarit PDF du § 13.3, sans couverture mocha ; en-tête ivoire avec logo couleur à gauche ; montants en Manrope 800 ; total sur bandeau pêche ; **TVA toujours affichée**.
- **Formule de tête** (devis, factures, avoirs) : le slogan court, « Nous transformons votre entreprise. L’IA est le moyen. » (§ 2), et lui seul. « Organisme de formation » n'y figure plus en tête ; les mentions légales du pied restent.
- **Présentations** : 16:9 (1920 × 1080) **[À VALIDER]** ; une idée par diapositive, 30 mots au plus, un visuel par diapositive, chiffres géants ; fonds en alternance ivoire, mocha, aplat d'appoint ; titre 48 px au moins, texte 24 px au moins ; logo + numéro en pied.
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
| Image de partage (OG) | 1200 × 630                                                                              | selon la famille (§ 10.5)                                        | selon la famille (§ 10.5)                                                      | selon la famille (§ 10.5)                                                  |

Les formats des plateformes changent : les revérifier au moment de créer un gabarit.

**Deux familles de visuels (18/12/2026, lève la contradiction avec le § 10)** :

1. **Les cartes illustrées du système d'images** (articles, rubriques, actualités des annuaires) : toujours sur **encre**, recette du § 10 (« plaquette validée »). Les **images de partage des pages** suivent les quatre familles du § 10.5, claires ou sombres.
2. **Les visuels éditoriaux faits à la main** (carrousels, épingles, posts, couvertures) : fond **ivoire ou mocha** et un aplat d'appoint, selon le tableau ci-dessus.
   Les deux familles ne se mélangent pas dans un même visuel. [Résolution proposée le 18/12/2026, à valider par la direction.]

**Images (v3.4)** — règles communes à toute image publiée (cartes, partage, articles, réseaux) :

- **Format de travail 1200 × 675** (16:9) avec une **zone sûre 1200 × 630** au centre : tout ce qui compte (titre, logo) tient dans les 630 px de haut, pour que le recadrage en image de partage (OG) ne coupe rien.
- **Aucun prix, aucun montant** dans une image : ils changent, l'image reste. Ils vivent dans le texte de la page.
- **JPEG ou PNG, moins de 300 Ko** par fichier publié.
- **Métadonnées de crédit** « Axion-IA.com » écrites dans le fichier (titulaire, crédit), à l'import par la banque d'images.
- **`ImageObject` et texte alternatif soigné** : la page déclare l'image en données structurées (`ImageObject`), et le `alt` dit ce qu'on voit en une phrase (30 à 125 signes), sans « image de ».
- **Le mot « réseau » est interdit dans les images** (titre, étiquette, texte incrusté), comme dans le reste du vocabulaire public.

**Mini-grille** : lisible en vignette de 300 px ; un seul message ; aucun texte dans la zone non sûre ; pas de point d'exclamation dans une publication d'apporteurs.

### 13.6 Vidéos

- **Formats** (Studio) : 1080 × 1920, 1080 × 1350, 1080 × 1080, 1920 × 1080.
- **Ouverture** : 2 s au plus, titre en Manrope 800 avec un mot en Fraunces italique, sur mocha ou ivoire, souligné qui se trace (D2) **[À VALIDER]**.
- **Fermeture** : carte de fin de 3 s, logo officiel sur ivoire, « Axion-IA.com » écrit en dessous **[À VALIDER]**.
- **Sous-titres** : toujours présents ; Manrope 800, ivoire chaud avec contour mocha, 2 lignes et 32 caractères par ligne au plus ; mot fort en or ou corail ; dans la zone sûre.
- **Bandeaux** (nom, lieu) : pilule inclinée (D12), encre à liseré safran, texte ivoire chaud.
- **Rythme** : un plan ou un texte toutes les 2 à 4 s ; pas d'effet de transition tape-à-l'œil ; coupes franches.
- **Musique** : instrumentale, sans paroles, sous la voix (−18 dB environ sous la parole) **[À VALIDER]**.
- **Style « tableau »** : fond sable `#f0e9da`, encre `#1a1815`, accent `#b23f16` ; remplace la palette ardoise `#110A05` / `#E9DCC8` / `#B44F29`. Annotation manuscrite permise (Caveat, Kalam).
- **Mini-grille** : lisible sans le son ; logo à la fin ; aucun bleu ; voix off « Axion I A point com ».

### 13.7 Visuels des challenges apporteurs

- Un challenge est une **invitation libre** : jamais de compte à rebours, de rareté, de reproche, de classement publié ni de compteur de progression (§ 2 ; filtre `formulesInterdites`).
- **Format** : carré 1080 × 1080 et story 1080 × 1920, même gabarit que les réseaux (§ 13.5) **[À VALIDER]**.
- **Fond** : ivoire ou safran ; un cachet rond (D10) avec la récompense en 6 mots au plus ; jamais de rouge d'alerte, de chronomètre ou de jauge.
- Le rouge vif et le grenat des flyers « problèmes » (§ 13.12) ne valent **pas** pour les challenges.
- **Logo** : en pied ; prénom de la personne au plus, jamais de nom de famille.
- **Mini-grille** : le texte passe `formulesInterdites` ; pas de « ! » ; aucune somme hors grille de `pricing.ts`.

### 13.8 Console et espaces (client, collaborateur, stagiaire)

- **Couleurs de la charte**. Console : **design plus sobre admis**, socle seul (ivoire, sable, blanc, mocha, texte). Espaces connectés : couleurs vives de la charte par rubrique (pictos, bandeaux, cartes). Partout, orange brique comme **seule couleur d'action**, couleurs de rôle avec forme pour les étiquettes. Système détaillé : `docs/admin-design-system.md` du site.
- **Espaces connectés : barre à gauche sur ordinateur, pas d'en-tête en haut** (Will, 29/12/2026). Au téléphone : barre haute compacte et onglets en bas. Code : `public/refonte/pages/chassis-barre.css` (espaces client et stagiaire).
- Pas de détails du § 8 (sauf D18 dans un parcours). Rayons 8 à 12 px admis. Texte 14 px au moins, tableaux 13 px au moins.
- Le bleu d'information et l'anneau de focus bleu de `admin.css` sont à remplacer (chantier à part).
- **Mini-grille** : une seule couleur d'action ; états vide, chargement, erreur, succès écrits ; focus visible ; « Axion-IA.com » dans les textes visibles.

### 13.9 Signatures e-mail

Base : la signature e-mail actuelle, mise à la charte :

- Bloc texte en tableau, 480 px de large au plus, trait vertical à gauche 3 px `#b23f16` (au lieu de `#c24a1b`). Ce trait brique de 3 px vaut pour la signature manuelle seulement, pas pour le châssis léger des e-mails automatiques (§ 13.2).
- « L'équipe Axion-IA.com » en Fraunces (repli Georgia) gras 16 px `#1a1815`.
- Accroche en italique 12,5 px `#524b41` : « Nous transformons votre entreprise. L’IA est le moyen. »
- Services en 12 px gris : « Audit IA · Implémentation de systèmes automatisés · Formation · Coaching 1-to-1 ».
- contact@axion-ia.com · **axion-ia.com** (gras `#b23f16`) ; « Réserver un appel : axion-ia.com/fr/appel » (gras `#8c3010`) ; LinkedIn · Facebook (`#8c3010`).
- Dernière ligne 11 px gris : « AXION IA SAS · interventions dans toute la France » (raison sociale réglementaire, inchangée).
- Mise à jour à la main dans la messagerie.

### 13.10 Imprimés

- **Cartes de visite** : plus tard, sur demande. Règles le moment venu : 85 × 55 mm, fond perdu 1,5 mm (PDF 88 × 58 mm, gabarit Vistaprint), socle et logo de la charte, « Axion-IA.com » en brique.
- **Kakémonos** : pas prévus pour l'instant.
- **Flyers et affiches** : famille « offres » au § 13.11, famille « problèmes » au § 13.12. Les anciens flyers listés dans `src/content/imprimes.ts` ne servent plus de modèle.
- **Mini-grille** : épreuve imprimée vérifiée ; aucun bleu ; aucune revendication de certification non délivrée.

### 13.11 Flyers et affiches : la famille « offres »

Dix supports validés le 01/01/2027 : neuf flyers A5 recto verso et un dépliant trois volets. Tout nouveau flyer ou toute nouvelle affiche qui présente une offre suit cette section. Les cotes sont **mesurées** dans les fichiers, sur la page coupée.

**En une phrase** : le sujet en grand dans un bandeau de couleur, toujours à la même place ; un titre compris en trois secondes ; une seule grande scène dessinée qui dit ce titre ; un cachet safran ; un pied identique partout.

#### 13.11.1 Formats

| Support               | Page coupée               | Page avec fond perdu  | Règle                                                                                                                                                                           |
| --------------------- | ------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Flyer A5              | 148 × 210 mm              | 154 × 216 mm          | portrait, recto et verso                                                                                                                                                        |
| Dépliant trois volets | 297 × 210 mm (A4 paysage) | 303 × 216 mm          | pli roulé. Extérieur, de gauche à droite : rabat 97, dos 100, couverture 100. Intérieur : 100, 100, 97                                                                          |
| Affiche A4, A3        | 210 × 297, 297 × 420 mm   | + 3 mm de chaque côté | même dessin que le recto A5, agrandi 1,414 fois (A4) ou 2 fois (A3). Le fond perdu reste à 3 mm. **[À ESSAYER : aucune affiche de la famille n'est encore au format A4 ou A3]** |

- Fond perdu : 3 mm sur les quatre côtés. Le bandeau, la scène et le pied vont jusqu'au bord du fond perdu.
- **Zone sûre** : viser 8 mm du bord coupé pour les textes courants. Les très grandes lettres du sujet et du titre commencent à 7,5 mm, pour paraître alignées avec le reste. Minimums mesurés sur les fichiers validés : 6 mm pour les textes et les titres, 4,5 mm pour la ligne de pied (slogan court et ligne légale). Dans le dépliant : 7 mm et 6 mm. Hors de ces minimums : le petit onglet de rappel du sujet, en haut du verso des flyers « problèmes » (§ 13.12), est entre 1,7 et 2,1 mm du bord. Et quelques mots écrits dans un dessin descendent à 3 mm.
- Fond de page : ivoire `#faf8f3`.

#### 13.11.2 Le recto A5, de haut en bas

| Élément                     | Place (gauche ; haut)                 | Taille                                        | Texte                                                                                                          |
| --------------------------- | ------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Bandeau de sujet**        | 0 ; 0                                 | toute la largeur × **30 mm** (1/7 de la page) | couleur du sujet (§ 13.11.3)                                                                                   |
| **Sujet**                   | 7,5 ; 6,6                             | boîte de 16,7 mm de haut, une seule ligne     | Manrope 800, **43 pt**, interligne 1,1, `letter-spacing: -.045em`                                              |
| **Logo** couleur            | 8 ; 34,5                              | 27 mm de large                                | version pilule blanche (§ 3)                                                                                   |
| **Public**                  | 39 ; 37,7                             | une ligne                                     | Manrope 800, 10,5 pt, `-.01em` : « Entreprises, associations, collectivités »                                  |
| **Titre**                   | 7,5 ; **48,5**                        | 2 ou 3 lignes                                 | Manrope 800, **34 à 47 pt**, interligne .99, `-.045em`, `#1a1815`                                              |
| **Dernière ligne du titre** | sous le titre, + 0,9 mm               | une ligne                                     | Fraunces italique **500**, même corps, `-.03em`, orange brique `#b23f16`                                       |
| **Phrase sous le titre**    | 8 ; 81 à 92,5 selon le titre          | 2 lignes (3 au plus), 130 mm de large         | Manrope 700, 10,8 pt, interligne 1,25 ; trait vertical de 0,8 mm de la couleur du sujet, texte à 3 mm du trait |
| **Cachet**                  | en haut à droite, 106 à 114 ; 45 à 71 | 34 mm (29 mm si le titre est long)            | voir § 13.11.4                                                                                                 |
| **Scène**                   | 0 ; 95 à 102                          | toute la largeur ; 66 à 73 mm visibles        | voir § 13.11.5                                                                                                 |
| **Pied**                    | 0 ; 168 au centre, 175 aux bords      | jusqu'en bas                                  | colline sombre, voir § 13.11.6                                                                                 |

- Le sujet tient sur **une ligne**. S'il est trop long à 43 pt, on réduit le corps, sans descendre sous 37 pt en A5 (30,5 pt sur un volet de 100 mm). Jamais deux lignes, jamais un bandeau plus haut.
- Le titre dit l'intérêt du lecteur. Il ne répète pas le sujet du bandeau.
- **Recto : 60 mots au plus**, bandeau et pied compris (mesuré : 42 à 57).
- Le nom d'une offre s'écrit comme au catalogue.

#### 13.11.3 Une couleur par sujet

Une couleur ne sert qu'à un sujet, sur tous les supports de la famille. Elle revient au verso.

| Sujet                                           | Bandeau                                                   | Texte du bandeau | Contraste          | Mot d'accent au verso   | Contraste          |
| ----------------------------------------------- | --------------------------------------------------------- | ---------------- | ------------------ | ----------------------- | ------------------ |
| La Journée IA                                   | jaune or `#e5a419`                                        | encre `#14100e`  | 8,70               | encre `#14100e`         | 8,70               |
| Formations IA                                   | vert profond `#1c5b38`                                    | blanc            | 8,07               | jaune clair `#ffd27a`   | 5,67               |
| Automatisations                                 | orange brique `#b23f16`                                   | blanc            | 5,81               | `#ffe3c9`               | 4,72               |
| Audit IA approfondi                             | mocha clair `#4a4038`                                     | blanc            | 10,09              | jaune clair `#ffd27a`   | 7,09               |
| Ce que l'IA apporte                             | corail `#eb8560`                                          | encre `#14100e`  | 7,26               | encre `#14100e`         | 7,26               |
| Dirigeants                                      | prune `#8c1d5e`                                           | blanc            | 8,56               | jaune clair `#ffd27a`   | 6,02               |
| Loi sur l'IA                                    | encre `#14100e` avec points et halos                      | blanc            | 5,88 au pire point | jaune clair `#ffd27a`   | 5,61 au pire point |
| Après votre Journée IA                          | sable profond `#e6dcc4`, filet `#e5a419` de 1,8 mm en bas | encre `#14100e`  | 13,87              | brique foncé `#8c3010`  | 6,05               |
| Toutes nos offres                               | blanc, encadré de cinq segments                           | encre `#14100e`  | 18,92              | orange brique `#b23f16` | 5,81               |
| Mise en place de l'IA (**pas encore de flyer**) | anis `#bcc93c`, réservé                                   | encre `#14100e`  | 10,41              | encre `#14100e`         | 10,41              |

- **« Toutes nos offres »** : cinq segments égaux, toujours dans cet ordre : Journée IA, Audit, Mise en place, Automatisations, Formations. Au recto, une rangée en haut (4,5 mm visibles) et une en bas (7,5 mm) ; au verso, une seule en haut (4 mm visibles). Le sujet s'écrit sur le blanc, jamais sur les segments.
- **« Loi sur l'IA »** : points `#ffd27a` à 30 % (16 % au verso), tous les 3 mm ; halo brique en haut à droite, halo vert en bas à gauche. Le contraste se mesure au pire point, motif compris.
- **Orange brique** : la dernière ligne du titre est toujours brique, quel que soit le sujet. C'est elle qui garde la marque sur chaque recto.
- **Nouveau sujet** : choisir une couleur de la charte encore libre. Elle doit s'écarter d'au moins 15 (ΔE 2000) de toutes celles du tableau. Parmi les couleurs validées, un seul couple est sous ce seuil : les deux bandeaux clairs « Après votre Journée IA » (`#e6dcc4`) et « Toutes nos offres » (blanc), à 12,4. Ils se distinguent par autre chose que le fond : un filet or en bas pour le premier, cinq segments de couleur en haut et en bas pour le second. Le couple le plus proche ensuite est Audit et Loi (15,9). Le bandeau, son texte et son mot d'accent atteignent 4,5:1. Ajouter la ligne ici **avant** de dessiner.
- **Aucun bleu. Aucun aplat noir uni** : l'encre porte toujours un motif ou des halos.

#### 13.11.4 Le cachet

- **Un seul par recto.** Disque safran à bord dentelé (54 crans), dégradé rond `#ffd27a` → `#ffb000` (70 %) → `#ffa000`, fin cercle pointillé à l'intérieur. Fichier maison, jamais redessiné.
- Diamètre : 34 mm ; 29 mm à côté d'un titre long ; 25 mm sur la couverture du dépliant.
- Texte encre `#14100e`, Manrope 800, penché de **+5°** : 8,6 à 9,6 pt, mot fort de 13,5 à 21 pt. Contraste mesuré par couleur du dégradé : 9,26 au moins. Sur la couverture du dépliant, texte de 8 pt au moins.
- **Un fait, 7 mots au plus**, compris sans lire le reste. Jamais un slogan, une urgence ou une remise.
- Place : en haut à droite, à côté du titre, à 5 mm au moins du bord coupé. Il peut descendre dans la scène si le titre prend toute la largeur. Il ne couvre ni un texte ni un visage.

#### 13.11.5 La scène dessinée et les personnages

- **Une seule scène, qui dit le titre.** Un objet très grand porte l'idée (une loupe, un écran, une machine, un meuble à tiroirs, des portes, un calendrier, un livre, un poteau à flèches, un tableau de clés). La personne qui ne lit pas comprend quand même de quoi il s'agit.
- **Jamais deux fois la même scène ni le même objet** dans la famille, versos compris.
- Dessin vectoriel maison, en aplats, sur toute la largeur. Repère de dessin : 770 unités pour 154 mm. Le bas de la scène passe derrière la colline du pied.
- Textes dans le dessin : 8 pt au moins une fois imprimés, 4,5:1 au moins, peu nombreux.
- **Personnages** : 1 à 4 par scène, le plus souvent 2, de 35 à 57 mm de haut. Un plan rapproché peut aller plus haut (76 mm, coupés par une table). Ils sont en action : ils montrent, tiennent, écrivent, valident.
  - Tête ronde **sans traits du visage**, cou, buste à épaules rondes, bras et jambes en traits à bouts ronds, pantalon `#3d362f`, chaussures encre.
  - Peaux variées, d'une personne à l'autre : `#5c3a28`, `#8c5a3c`, `#c98a5e`, `#f0c19c`.
  - Coiffures variées : chignon, court, boucles, long, casque de chantier pour un métier de terrain.
  - Hauts, avec leur teinte d'ombre et leur teinte claire : prune `#8c1d5e` (`#6b1447`, `#a3306f`) ; vert `#1c5b38` (`#14492c`, `#2f7d50`) ; or `#e5a419` (`#b9800d`, `#f2b93a`) ; brique `#b23f16` (`#8c3010`, `#c9562b`) ; corail `#eb8560`.
  - Ces teintes d'ombre, de lumière et de peau servent **seulement dans un dessin**, jamais en fond ni en texte.
- **Interdits** : photo, portrait, personne reconnaissable, image faite par IA, robot, cerveau, ampoule, fusée, engrenage, drapeau, logo d'un tiers.

#### 13.11.6 Le pied : identique partout

Fond : mocha `#2a2520`, trame de points blancs à 10 % tous les 1,6 mm, halo brique `#b23f16` à droite, halo vert `#1c6e42` en bas à gauche, léger halo anis en haut au centre. Au recto, le haut est une **colline** (`ellipse(136mm 45mm at 50% 100%)`) ; au verso, le haut est droit.

| Élément                                                            | Recto A5                            | Verso A5                               | Couleur                     | Contraste le plus bas mesuré |
| ------------------------------------------------------------------ | ----------------------------------- | -------------------------------------- | --------------------------- | ---------------------------- |
| « Un premier échange »                                             | 16,5 pt, 800                        | 13 pt                                  | `#faf8f3`                   | 8,26                         |
| « gratuit. » (Fraunces italique)                                   | 16,5 pt                             | 13 pt                                  | `#ffd27a`                   | 5,90                         |
| Téléphone                                                          | 21 pt, 800                          | 17 pt                                  | `#faf8f3`                   | 9,38                         |
| Nom                                                                | 10,5 pt, 700 (15 pt sans téléphone) | 9,5 pt (13 pt)                         | `#faf8f3`                   | 7,56                         |
| « Visez le code avec votre téléphone. » (seulement sans téléphone) | 11 pt                               | 10 pt                                  | `#ffd27a`                   | 6,53                         |
| **QR**                                                             | **25 mm**, à droite : 115 ; 174,3   | **24 mm** : 116 ; 174,2                | pavé blanc, coins de 2 mm   |                              |
| Slogan court                                                       | 9,8 pt, 700, à 200,6 mm du haut     | 9,4 pt, à 193,9 mm                     | `#faf8f3`, fin en `#ffd27a` | 6,21                         |
| Ligne légale                                                       | absente                             | 8 pt, 500, interligne 1,22, à 198,4 mm | `#f0e9da`                   | 6,91                         |

- **Slogan court, mot pour mot** : « Nous transformons votre entreprise. _L'IA est le moyen._ » (§ 2). Aucun autre.
- **QR** : toujours en bas à droite, au recto **et** au verso. Le pavé blanc comprend la marge blanche du code (4 modules de chaque côté). Essai de lecture sur une épreuve papier, avant tirage.
- **Nom, téléphone, QR** : emplacements remplis par le programme (`data-auto="nom"`, `"telephone"`, `"qr"`). Sans téléphone, `class="sans-tel"` sur `body` : le nom grandit et la phrase du QR apparaît. Les deux versions sont rendues et regardées. Sur les modèles, on laisse [Téléphone], [Nom], [QR] : jamais un faux numéro ni un code d'exemple.
- **Ligne légale** : au verso de chaque flyer et au dos du dépliant, la même sur toute la famille. Raison sociale AXION IA SAS, ville du siège, numéro RCS, « Conditions générales sur Axion-IA.com. », « Ne pas jeter sur la voie publique. » Elle vient d'une seule constante. C'est le seul endroit où la ville du siège s'écrit.
- L'imprimeur dit quelles mentions il ajoute (son nom, le tri).

#### 13.11.7 Le verso

| Élément        | Place et taille                                                                                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bandeau        | même couleur que le recto, **27 mm**                                                                                                                                   |
| Titre du verso | 8 ; 7 mm. Manrope 800, 18,5 à 25 pt, interligne 1,04, `-.04em`, sur deux lignes ; la seconde en Fraunces italique 500, `-.02em`, couleur « mot d'accent » du § 13.11.3 |
| Logo couleur   | en haut à droite, 25 mm de large, à 8 mm du bord                                                                                                                       |
| Public         | sous le logo, aligné à droite, 8 pt, deux lignes                                                                                                                       |
| Corps          | entre 28 et 172,5 mm                                                                                                                                                   |
| Pied           | à partir de 172,5 mm                                                                                                                                                   |

- Le verso **répond** au recto : ce qu'on obtient, comment ça se passe, pour qui.
- La couleur du sujet revient au moins une fois dans le corps (bande, liseré, tuile).
- Cartes douces permises : `#d9ecdf`, `#fbeccb`, `#f5e3d8`, `#e6dcc4`, `#eef2c4`, `#f6dcea`. Pictogrammes au trait (§ 11), un seul par idée, le même partout : calendrier pour La Journée IA, loupe pour l'audit, couches pour la mise en place, flèches qui tournent pour les automatisations, équipe pour les formations.
- **Aucun texte sous 8 pt.** Le texte qui se lit vise 10,5 pt ; 8 à 9 pt est réservé aux conditions et aux détails de cartes.
- Viser **220 mots au plus** (mesuré : 114 à 324). Au-delà, on retire du texte avant de réduire le corps.

#### 13.11.8 Le dépliant

Couverture : même bandeau de 30 mm, même logique que le recto A5. Sujet à 30,5 pt, public à 8,7 pt, titre à 36 pt (haut à 45,5 mm), cachet de 25 mm, logo de **25 mm au moins**. Pas de contact sur la couverture : il est au dos, avec un QR de 31 mm et la ligne légale. À l'intérieur, chaque offre garde sa couleur et son pictogramme.

#### 13.11.9 Textes : ce qui est interdit

- Nom : « Axion-IA.com » (§ 0). Vouvoiement. Aucun point d'exclamation, aucun tiret long.
- **Prix** : seulement celui que la charte et le catalogue autorisent (§ 13 bis), lu dans sa source, jamais retapé. Tout le reste : « sur devis, après un échange ».
- **Garantie** : seulement si le support parle de La Journée IA, une fois, avec sa condition juste à côté, texte de la source (§ 13 bis).
- Jamais : promesse chiffrée sans source, délai, durée de l'échange, faux avis, client non autorisé, certification ou financement, « obligatoire » ou « conformité » à propos de la loi, suppression de postes, urgence, rareté.
- Aucune ville hors de la ligne légale.

#### 13.11.10 L'épreuve de la table

On pose **tous** les rectos de la famille côte à côte sur une seule image, le nouveau compris. Une personne qui les découvre doit dire en un coup d'œil ce que chacun concerne. Le support est à refaire si :

1. son sujet ne se lit pas en petit (planche à 389 px de large par A5) ;
2. sa couleur ou sa scène se confond avec une autre ;
3. son bandeau, son logo ou son pied n'est pas à la même place que les autres.

Même épreuve pour les versos.

#### 13.11.11 Créer un nouveau support, pas à pas

1. **Sujet** : un nom court, celui du catalogue. Vérifier qu'aucun support n'en parle déjà.
2. **Couleur** : la prendre au § 13.11.3, ou y ajouter une ligne (écart et contrastes calculés).
3. **Titre** : deux ou trois lignes, la dernière en italique brique. Le faire lire trois secondes à quelqu'un.
4. **Scène** : un objet géant jamais utilisé, une à quatre personnes qui agissent.
5. **Cachet** : un fait.
6. **Verso** : la réponse, avec la source de chaque fait notée à part.
7. **Fabriquer** à partir du socle commun (bandeau, polices, pied et ligne légale y sont écrits une fois). Ne jamais recopier un ancien flyer à la main.
8. **Contrôler** : mots interdits, bleu, contrastes, débordements, tailles, avec et sans téléphone.
9. **Épreuve de la table**, recto et verso.
10. **Validation de la direction**, puis fichier d'impression : PDF vectoriel, fond perdu de 3 mm, conversion CMJN Fogra39, épreuve papier.

#### 13.11.12 Liste de contrôle

- [ ] Page de 154 × 216 mm, fond perdu rempli sur les quatre côtés ; aucun texte à moins de 6 mm du bord coupé, ligne de pied à 4,5 mm au moins, hors les deux écarts nommés au § 13.11.1
- [ ] Bandeau de 30 mm au recto, 27 mm au verso, même couleur, sujet sur une ligne
- [ ] Couleur propre à ce sujet, contrastes de 4,5:1 au moins au pire point
- [ ] Titre compris en trois secondes ; dernière ligne en italique brique
- [ ] Une scène, un objet nouveau, des personnages variés et sans visage
- [ ] Un seul cachet, un fait, 7 mots au plus
- [ ] Logo de 25 mm au moins, non modifié
- [ ] Pied, slogan et ligne légale identiques aux autres
- [ ] QR de 25 mm au recto et 24 mm au verso, lu sur papier
- [ ] Aucun texte sous 8 pt, dessins compris ; recto de 60 mots au plus
- [ ] Aucun bleu, aucun aplat noir uni, aucune photo
- [ ] Versions avec et sans téléphone regardées, avec un nom long
- [ ] Épreuve de la table réussie, recto et verso
- [ ] Épreuve papier regardée, surtout l'anis, le corail et les textes de 8 pt

### 13.12 Flyers et affiches : la famille « problèmes » (décision de Will, 01/01/2027)

Un flyer « problèmes » part d'une difficulté du dirigeant. Dosage retenu : **« franc »** (variante R2 des maquettes). La famille « offres » (§ 13.11) ne change pas. Formats, fond perdu, zone sûre, logo, personnages, pied, ligne légale et textes interdits : ceux du § 13.11.

**Recto**

- **Titre** : il nomme un **vrai problème de dirigeant** (trésorerie, marges, ventes, recrutement…), pas une tâche. La réponse est au dos.
- **Tête**, du bord haut à la courbe de la scène : fond sombre mocha `#2a2520` ou encre `#14100e` **à motifs**, les mêmes que les héros des pages apporteurs (trame de petits points clairs `#f7f3ea` à 28 %, grandes lueurs en ellipse parties des bords), fondu vers le grenat `#85111f`.
- **Dosage**, tête de 154 × 106 mm avec fond perdu : lueur principale centrée à 160 ; 112 mm (rayons 150 × 104 mm, opacité 1, pleine sur 20 %), seconde à 158 ; 14 mm (rayons 78 × 66 mm, opacité 0,88, pleine sur 5 %), fondu à plusieurs arrêts. La trame s'efface derrière les petits textes.
- **Sujet** : un onglet de la couleur du sujet, en haut à gauche, à la place du bandeau pleine largeur.
- **Textes** : ivoire. La fin du titre, en Fraunces italique, se pose en rouge vif `#d0112b` sur une étiquette ivoire légèrement inclinée, soulignée d'un trait de feutre.
- **Rouge vif** : en petite touche (ce mot, un détail du dessin), moins de 5 % de la surface.
- **Renvoi** : pastille ivoire « La réponse au dos ».

**Verso** : la solution, dans les couleurs habituelles (§ 13.11.7). En tête seulement, la même trame et un coin de grenat (moins de 3 % de la page), titre ivoire et `#ffd27a`. **Aucun rouge vif.**

**Jamais** : aplat noir uni, aplat de rouge vif, rouge vif posé sur le grenat, urgence ou panneau d'alerte, bleu.

**Épreuve de la table** (§ 13.11.10) : les deux familles posées ensemble se distinguent d'un coup d'œil. Avant tout tirage, une épreuve papier (fondus, points, rouge vif).

---

## 13 bis. La Journée IA (offre)

L'offre principale d'Axion-IA.com. Source de vérité des décisions : décisions de la direction du 10/12/2026. Les textes viennent de `src/content/journee-ia-commun.ts` et de `src/content/offre.ts`, jamais retapés.

- **Nom** : « La Journée IA ». Le prix (1 490 € HT, dans vos locaux, partout en France) est lu dans `pricing.ts`.
- Le tarif hors métropole (1 690 € HT) n'apparaît que dans les CGV, article 47.5 ; jamais ailleurs.
- **Ce que le client obtient** (concret, zéro terme technique ; ne pas annoncer de nombre au public) :
  1. au moins 10 000 € de gains identifiés par an, sinon la journée est remboursée intégralement (sur demande écrite, conditions : CGV art. 47.10) ;
  2. la formation de vos équipes l'après-midi, jusqu'à 15 personnes, avec une attestation par personne ;
  3. Le Bras droit IA, « votre assistant intelligent » : mis à votre disposition dès la fin de votre Journée IA, il vous fait gagner des heures chaque semaine. Plus de productivité, plus de rentabilité ;
  4. son entreprise mise en avant : une page sur Axion-IA.com avec un lien vers son site (jamais « backlink », « dofollow » ni « SEO » côté client) ;
  5. le rapport : tout ce que l'entreprise peut gagner, en heures et en euros, avec le plan ;
  6. la déduction : « Vos 1 490 € HT sont déduits » si l'entreprise confie à Axion-IA une automatisation ou une intégration dans les 60 jours (conditions : CGV art. 47.7 ; pas les formations ni les audits). Jamais sur l'accueil ; jamais « journée offerte ».
- **Le Bras droit IA** : nom choisi par Williams le 10/12 (il remplace « L'Établi IA »). Sous-titre « votre assistant intelligent ». Il sert tous les jours. Phrase de référence : « Le Bras droit IA, votre assistant intelligent : mis à votre disposition dès la fin de votre Journée IA, il vous fait gagner des heures chaque semaine. Plus de productivité, plus de rentabilité. » On le présente par ses gains (des heures gagnées chaque semaine, productivité, rentabilité) et comme mis à disposition dès que l'on est client ; ni « gratuit », ni « payant », ni prix ; **jamais de durée ni de date** (ni « 1 an », ni « bientôt ») : décision de la direction du 13/12/2026.
- **Règle de remboursement, mot pour mot** (`REGLE_REMBOURSEMENT.phrase`) : « Si les gains identifiés dans votre rapport n’atteignent pas 10 000 € HT par an, la journée vous est remboursée intégralement (prix TVA comprise, hors dépassements ; conditions : CGV art. 47.10), sur demande écrite. » 10 000 € est le plancher, pas le plafond.
- **Premier contact** : « un échange, en visio ou par téléphone, gratuit, sans engagement ». L'étiquette « Diagnostic IA » ne s'écrit plus, ni en public ni en interne (`PREMIER_CONTACT` dans `src/content/offre.ts`). **Jamais de durée.**
- **Bouton** : « Réserver un appel » (vers `/appel`), un seul bouton principal par écran (V12).
- **Version apporteur** : jamais de lien ni de bouton qui contourne l'apporteur (pas de « Réserver un appel », pas d'`axion-ia.com/appel`). L'appel à l'action est l'apporteur : prénom, téléphone en grand, QR de sa page. La version générique garde `/appel`.
- **Interdits** : jamais « prix ferme » ; jamais « 45 minutes » ni aucune durée pour le premier contact ; jamais « garanti », « offert », « GRATUIT 1 AN », « chiffre d'affaires » comme résultat promis ; jamais « TPE et PME » seuls (entreprises, associations, collectivités, organisations) ; jamais « partout en France » seul quand la place le permet ; Grenoble se cite parmi les autres villes d'intervention, jamais seule ni en tête ; l'adresse du siège reste dans les mentions légales ; jamais de fausse urgence, faux témoignage ni fausse rareté ; jamais l'étranger ni son prix en public : uniquement dans les CGV (décision de la direction du 13/12/2026).
- **Avant toute mise en ligne ou impression** des gains : Le Bras droit IA ouvert chez un vrai client et son nom vérifié (INPI, EUIPO) ; la page entreprise réellement livrée ; les CGV (art. 47.7 et 47.10) publiées avec la déduction. La règle des 10 000 € est déjà en vigueur.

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
  /* Page fondateur seulement (§ 5.5) */
  --color-pep-fondateur-terracotta: #9a3412;
  --color-pep-fondateur-terracotta-fonce: #7c2a0e;
  --color-pep-fondateur-or: #c9a227;
  --color-pep-fondateur-nuit: #1c1917;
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

Adapter une page, c'est d'abord **choisir ses blocs** (§ 8 bis), puis les remplir.

1. **Lire la page comme un visiteur pressé** : captures à 360 et 1440 px ; repérer les écrans où le texte occupe plus de la moitié.
2. **Classer le contenu** : chaque morceau de texte reçoit son bloc avec le tableau « quel contenu, quel bloc » (§ 8 bis). Ce qui n'entre dans aucun bloc est coupé, replié (B12) ou devient une exception justifiée.
3. **Suivre la recette** du type de page (service, ville, métier, article, atterrissage, recrutement, à propos) : ordre des blocs, fonds, détails permis, nombre de mots.
4. **Nom** : chaque « Axion-IA », « Axion IA », « AxionIA » du texte devient « Axion-IA.com » (pas les URL, pas la raison sociale).
5. **Voix** : vouvoiement, phrases courtes, aucun mot interdit (§ 2).
6. **Remplir chaque bloc dans son contenu maximal** : réponse courte de 40 mots (B2, V9) ; paragraphes de 40 mots au plus (V1) ; le reste dans B12 (V11).
7. **Titres** : 8 mots au plus (V8) ; un mot en italique serif de couleur (D3), et un souligné à la main sur le H1 (D1).
8. **Fonds** : ceux de la recette ; alternance (V5) ; deux aplats d'appoint au plus (§ 6).
9. **Couleurs** : tout bleu devient orange brique (actions) ou mocha (fonds) ; `#c24a1b` devient `#b23f16` ; touches d'appoint par jetons `--color-pep-*` (15 % au plus).
10. **Détails** : seulement ceux que la recette permet, dans les maximums du § 8.23. Retirer contours noirs et capitales espacées.
11. **Contrôler** : grille du § 1.3, contrastes du § 5.4, budgets de performance, aucun débordement à 360 px.
12. **Livrer** une page à la fois ; garder le texte SEO, repliable ; JSON-LD au mot près.

---

## 17. Gouvernance

- **Version en vigueur** : 3.13 du 02/01/2027.
- **Comment demander un changement** : on écrit la demande (ce qui change, pourquoi, une capture). **La direction décide.** Puis on modifie **d'abord cette charte** (les copies de la charte, dans le même lot), on ajoute une ligne au journal, et **seulement ensuite** les pages, e-mails, gabarits ou le Studio. Aucune page ne change de style avant la charte.
- **Comment adapter une page existante** : § 16.
- **Qui fait quoi** : la session qui modifie la charte met aussi à jour `docs/charte/charte-axion-ia-com.html` et les aperçus si une recette du § 8 ou un bloc du § 8 bis change, et la liste des changements du Studio si le Studio est concerné.

### Journal des changements

| Version | Date       | Changement                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1.0     | 05/12/2026 | Charte unique : règle d'or, pages visuelles d'abord, socle, palette d'appoint, contrastes, réseaux, e-mails, PDF, jetons.                                                                                                                                                                                                                                                                                                      |
| 2.0     | 05/12/2026 | Finition : 22 détails modernes du hub inventoriés (aperçu, code, usage, maximum) ; mot d'accent en Fraunces italique de couleur (correction) ; voix et ton ; logo complet ; photos et illustrations ; icônes ; déclinaisons par support (10) ; accessibilité ; gouvernance ; garde-fous proposés ; absorption de la PR #3054 ; anciennes chartes vidées.                                                                       |
| 3.0     | 05/12/2026 | Blocs visuels : nouvelle section § 8 bis (20 blocs B1 à B20, dont 13 extraits des maquettes et 7 [À VALIDER] ; aperçus, code, contenu maximal, fonds, téléphone, accessibilité) ; tableau « quel contenu, quel bloc » ; recettes de 7 types de pages ; § 1.3 et § 16 réécrits autour des blocs ; photos du fondateur précisées (§ 10) ; points ouverts réduits (§ 21) ; rayons des questions repliables (§ 9).                 |
| 3.1     | 05/12/2026 | Précisions : héros sombre de B1 réservé aux pages de campagne, citation seule de B8 validée, FAQ sur mocha de B12 retirée, règle « sombre ou clair » (§ 6) ; mode d’emploi pour ajouter une photo du fondateur (§ 10) ; voix : public visé et signature des articles (§ 2) ; documents remplacés complétés (§ 22).                                                                                                             |
| 3.2     | 06/12/2026 | Pages du site : mobile d’abord ; largeurs de contrôle de 320 à 2560 px ; portables de 13 à 14 pouces et écrans de 15 à 17 pouces (§ 13.1).                                                                                                                                                                                                                                                                                     |
| 3.3     | 08/12/2026 | Échelle typographique du fondateur et de Rejoindre (§ 5.5) ; palette du fondateur (§ 5.5 et § 15) : terracotta `#9a3412`, doré `#c9a227` sur nuit `#1c1917`, page `/fr/equipe/williams` seulement ; décision de la direction du 07/12/2026, maquette v8 validée le 08/12/2026.                                                                                                                                                 |
| 3.4     | 15/12/2026 | Images : format 1200 × 675 à zone sûre 1200 × 630, aucun prix ni montant, JPEG ou PNG sous 300 Ko, métadonnées de crédit, `ImageObject` et `alt` soignés, mot « réseau » interdit (§ 13.5) ; articles : illustration de rubrique (la fin des photos Unsplash est remplacée en 3.7) ; style unique des cartes (§ 10).                                                                                                           |
| 3.5     | 16/12/2026 | § 13 bis La Journée IA (offre) ; premier contact sans durée (§ 8, exemple « On en parle »).                                                                                                                                                                                                                                                                                                                                    |
| 3.6     | 18/12/2026 | Cartes illustrées : les 4 motifs (arches, soleil, galets, vagues), la table rubrique → touche, la pastille inclinée, le logo et la géométrie des cartes (§ 10.1 à 10.4) ; gris de texte et contrastes mesurés (§ 4 bis) ; deux familles de visuels sur les réseaux, contradiction du § 13.5 levée.                                                                                                                             |
| 3.7     | 19/12/2026 | Articles : retour des photos Unsplash dans les nouveaux articles (décision de la direction du 19/12/2026, remplace la règle v3.4) ; exception à l'interdit des photos de banque d'images limitée aux articles ; illustration de rubrique en repli et pour l'image de partage (§ 10).                                                                                                                                           |
| 3.8     | 23/12/2026 | § 2 et exemple du bloc B2 : l’équipe d’Axion-IA.com suit le dossier ; plus de « un seul interlocuteur » (AU28).                                                                                                                                                                                                                                                                                                                |
| 3.9     | 30/12/2026 | Mise à jour : § 13.2, e-mails en version plus légère (à compter de la mise en ligne de la PR #5671) ; § 13.4, formule de tête des devis, factures et avoirs ; § 13.9 et § 13 bis alignés sur les décisions du 29/12/2026 (accroche de signature, Grenoble, nombre de gains non annoncé, garantie en vigueur) ; accords internes (logo d’e-mail, « Réserver un appel » en signature, Grenoble, trait de la signature manuelle). |
| 3.10    | 31/12/2026 | § 13.8 : espaces connectés, barre à gauche sur ordinateur, pas d'en-tête en haut (Will, 29/12/2026).                                                                                                                                                                                                                                                                                                                           |
| 3.11    | 01/01/2027 | § 13.11 : flyers et affiches, famille « offres » (formats, bandeau, couleur par sujet, cachet, scène, pied, épreuve de la table). § 13.12 : famille « problèmes », avec le grenat `#85111f` et le rouge vif `#d0112b` qui lui sont réservés (§ 5.2 bis, 5.4). Exceptions imprimées aux § 3, 5.5, 6, 7, 8 (D3, D10, D14, D20), 10 et 13.10 ; rien pour les challenges (§ 13.7).                                                 |
| 3.12    | 02/01/2027 | § 10.5 : les quatre familles d'images (arches claires, encre et aplats, carte inclinée, photo et bandeau), formats variés et règles communes (Will, 02/01/2027) ; § 10 et § 13.5 : fin de la contradiction sur le fond des images de partage. Cartes d'articles inchangées.                                                                                                                                                    |
| 3.13    | 02/01/2027 | § 9 : dans l’espace apporteur, le bouton principal reste safran à texte encre (décision du propriétaire, maquettes validées le 02/01/2027).                                                                                                                                                                                                                                                                                    |

---

## 18. Garde-fous automatiques proposés (non installés tant que la direction n'a pas validé)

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

## 20. Ce qui ne change pas sans décision de la direction

- Le logo, l'orange brique `#b23f16`, l'ivoire `#faf8f3`, le mocha `#2a2520`, la police Manrope.
- La règle d'or « Axion-IA.com ».
- L'absence de bleu.
- Le principe « pages visuelles d'abord ».

## 21. Ce que la direction doit valider

**Points ouverts** :

1. **Cartes de personnes du hub** (B9) : framboise et mandarine (maquette du hub) ou famille de la personne (v4, prune ou vert) ? Proposition : la famille de la personne.
2. **Palette du Studio** (« colonne 4 » du 07/11) : remplacée par le socle ; alignement préparé à part, appliqué après accord.
3. **Couleur du navigateur** (`theme_color`, `themeColor`, aujourd'hui `#c24a1b`) : encre `#14100e` comme le hub, ou `#b23f16` ?
4. **Charte PDF Qualiopi v1** gelée (bleu `#1F5FA8`) : une v2 alignée sur le § 13.3 ?
5. **Blocs [À VALIDER]** (§ 8 bis) : B5, B6, B13, B14, B16, B17, B18.

**Propositions marquées [À VALIDER]** : gabarit de présentation 16:9 (§ 13.4) ; ouverture, fermeture et musique des vidéos (§ 13.6) ; gabarit des visuels de challenges (§ 13.7).

## 22. Documents remplacés

Chacun est **vidé** et ne garde qu'une ligne de renvoi ici. Exception : un document cité par du code ou des tests garde son fichier, avec le renvoi en tête et sa section couleurs retirée. L'ancien texte reste dans l'historique git.

**Dépôt du site `axion-ia`** :

| Document                                                                                                                                | Traitement                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `Design.md`                                                                                                                             | cité par du code (`scripts/check-radius.ts`, `ci.yml`, commentaires) : renvoi en tête, palette (§ 2) retirée |
| `_AUDIT/visual-style-guide.md`                                                                                                          | vidé, une ligne de renvoi                                                                                    |
| `docs/adr/0002-design-pivot-editorial-v3.md`                                                                                            | cité par du code (`src/app/[locale]/design/page.tsx`) : renvoi en tête, sections couleurs retirées           |
| `.claude/skills/axionia-qualiopi/reference/03-design-charte.md`                                                                         | vidé, une ligne de renvoi ; ses règles PDF et supports sont reprises au § 13.3                               |
| `docs/design/charte-v4.html` et `Design.md` v4 (PR #3054)                                                                               | **remplacés** par ce document et `docs/charte/charte-axion-ia-com.html` ; la PR est à fermer                 |
| `docs/design/gabarits-articles/PLAN.md`, `docs/admin-design-system.md`                                                                  | compatibles ; renvoi ajouté                                                                                  |
| `src/components/services/DESIGN_RULES.md`                                                                                               | renvoi en tête ; ses règles de couleurs sont remplacées par ce document                                      |
| `docs/pilotage-seo-geo/CONCEPTION-ENCART-VIDEO.md`, `docs/pilotage-seo-geo/CONCEPTION-CHAINE-EDITORIALE-IA.md`                          | conceptions de chantier : renvoi à ajouter (couleurs périmées)                                               |
| `_LMS-ELEARNING/05-FRONTEND-APPRENANT/*.md`, `_LMS-ELEARNING/10-SKILLS/skill-axionia-lms-authoring.md`                                  | renvoi à ajouter (couleurs périmées)                                                                         |
| `.claude/skills/axionia-qualiopi/SKILL.md`, `.claude/skills/axionia-qualiopi/reference/01-codebase-contract.md`                         | renvoi à ajouter (orange et bleu périmés)                                                                    |
| `_AUDIT/**`                                                                                                                             | archive : un renvoi global dans un `LISEZ-MOI`                                                               |
| `src/content/press.ts` `BRAND_PALETTE`, `src/server/qualiopi/documents/charte/v1/couleurs.ts`, gabarit d'e-mail, images OG, `admin.css` | **code** : à aligner par leurs chantiers (couleurs codées en dur)                                            |

Les documents internes remplacés (notes et chartes de travail, Studio, anciennes chartes conservées hors dépôt) sont listés dans la copie interne de cette charte.
