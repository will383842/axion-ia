# Harmonie des pages 2027 : rapport de contrôle

Relevé du 24/12/2026, sur `origin/main` au commit `40de7bf76`. Lecture seule : aucun fichier du site n'est modifié.

Dans ce rapport, `~/` veut dire `src/app/[locale]/` et `css/` veut dire `public/refonte/pages/`.

## Ce que ce contrôle prouve, et ce qu'il ne prouve pas

**Méthode.** Un script a lu le code de chaque page, en a reconstitué le squelette (balises, classes, textes fixes), puis l'a affiché avec les vraies feuilles CSS dans un navigateur local, à 390 et 1440 px. Les écarts classés ci-dessous ont ensuite été relus dans la source, à la ligne citée.

**Il prouve :**

- la taille, la couleur, la hauteur et le rayon que les feuilles CSS donnent aux titres et aux boutons, à 390 et à 1440 px ;
- l'ordre des titres écrits dans le code ;
- les classes utilisées qui n'existent dans aucune feuille chargée par la page.

**Il ne prouve pas :**

- l'aspect du site en ligne, qui n'a pas été consulté ;
- le rendu avec les vraies données. Les textes venus de la base (articles, avis, offres, villes) sont remplacés par un mot neutre, donc un débordement dû à un texte long n'est pas vu ;
- le comportement après un clic, ni les contrastes, ni la qualité des images ;
- l'absence de mots interdits dans les articles et contenus de la base. Les textes des grands fichiers de `src/content` ne sont contrôlés que là où le script a pu les rattacher à une page 2027.

**Trois mesures écartées.** Le script signale un débordement à 390 px sur `/presse` et sur des écrans de l'espace formateur (`remuneration`, accueil, `sessions`). Il affiche côte à côte des variantes de texte qui ne coexistent pas en vrai : la mesure ne vaut rien sur ces écrans. À regarder sur une capture réelle.

**Pages encore éteintes.** Le signe ⏸ marque une page dont la clé vaut « ancienne » dans `src/lib/refonte/pages.ts` : le public ne voit pas encore la version 2027.

## En résumé

L'ensemble est cohérent sur l'essentiel : un seul h1 par écran, un seul saut de titre, toutes les images ont un attribut `alt`, le bouton d'appel porte presque partout le même libellé, et aucun bleu hors charte n'est posé par les feuilles 2027.

Trois sujets ressortent :

1. **Des classes collées sans espace** : la variante de mise en page ne s'applique pas, et parfois le style de base non plus.
2. **Des durées d'échange encore écrites** (15, 20 minutes) sur le simulateur et les candidatures.
3. **Deux échelles de titres** : le h2 monte à 56 px sur les pages du socle et à 72 px sur les pages issues des maquettes, si bien que le h2 dépasse souvent le h1.

## Valeurs de référence (socle commun)

Source : `public/refonte/socle-2027.css`, et `docs/charte/CHARTE-AXION-IA-COM.md` § 7 et § 9.

| Élément | À 390 px | À 1440 px | Source |
| --- | --- | --- | --- |
| h1 | 36 px | 80 px | `--fs-h1` |
| h2 | 29,6 px | 56 px | `--fs-h2` |
| h3 | 20 px | 24 px | `--fs-h3` |
| Marge haute et basse de section | 40 px | 61,4 px | `--sec-v` |
| Gouttière | 16 px | 48 px | `--gutter` |
| Bouton | 56 px de haut, rayon 999 px | identique | `--btn-min-h`, `--radius-pill` |
| Cible tactile | 44 px au moins | 44 px au moins | charte § 14 |

Couleurs : orange brique `#b23f16`, brique foncé `#8c3010`, ivoire `#faf8f3`, sable `#f0e9da`, mocha `#2a2520`, encre `#14100e`, plus la palette d'appoint. **Aucun bleu** (teinte de 170° à 260°).

**La charte et le socle ne disent pas la même chose** pour le h2 : la charte § 7 donne `clamp(1.85rem, 1rem + 4vw, 4.5rem)`, soit 72 px à 1440 px, et le socle 56 px. C'est l'origine des deux échelles.

# Écarts réels

## Bloquant

### B1. Confirmation de la vidéo apporteur : le premier écran perd son style quand le calendrier s'affiche

- **Où :** `~/apporteur-affaires/video/merci/_v2027/Corps.tsx:77`
- **Ce qu'on voit :** il manque un espace entre `avm-hero` et `avm-hero--cal`. La page reçoit la classe `avm-heroavm-hero--cal`, qui n'existe pas. Le fond, les marges et toute la disposition « calendrier » (`css/apporteur-video-merci.css:6`, 251, 350 et 412 à 439) sont perdus. À 390 px, la page passe à 428 px de large et défile de côté ; avec l'espace remis, elle revient à 390 px.
- **Quand :** seulement si la réservation directe est allumée (`RESERVATION_DIRECTE_ACTIVE`) et le calendrier lisible. Le réglage de la production n'a pas été vérifié.
- **Correction :** écrire `" avm-hero--cal"`, avec l'espace en tête.

### B2. Simulateur : un lien partagé affiche le rapport sans cadre, avec la démonstration en dessous

- **Où :** `~/roi/_v2027/Corps.tsx:141`
- **Ce qu'on voit :** même faute, `sm-outilsm-outil--ouvert`. Le rapport perd son cadre (fond, bordure, marges), et l'aperçu de démonstration reste affiché dessous alors que `css/simulateur.css:292` à 296 devait le cacher.
- **Quand :** quand l'adresse contient des réponses déjà données (lien partagé ou repris).
- **Correction :** écrire `" sm-outil--ouvert"`, avec l'espace en tête.

### B3. Journée IA : le h1 est plus petit que tous les grands h2

- **Où :** `css/journee-ia.css:111` (téléphone) et `:95` (ordinateur) ; h2 à `:49`
- **Ce qu'on voit :** h1 de 26 px contre h2 de 31,6 px au téléphone ; h1 de 55,8 px contre 72 px à l'ordinateur. C'est le plus petit h1 des pages d'offre.
- **Correction :** remonter le h1 à 36 px au moins au téléphone et au-dessus du h2 à l'ordinateur, ou ramener les h2 à l'échelle du socle.

### B4. Des durées d'échange sont encore écrites

La règle interdit toute durée du premier échange dans un texte public.

| Fichier et ligne | Texte | Pages |
| --- | --- | --- |
| `src/components/roi/v2/ReportView.tsx:782` | « En parler vingt minutes » (bouton vers `/appel`) | `/roi`, `/simulateur` |
| `src/components/roi/v2/ReportEmailForm.tsx:364` | « Quinze minutes au téléphone sur votre plan » | `/roi`, `/simulateur` |
| `~/devenir-commercial-ia/candidature/_v2027/Corps.tsx:41` | « réserver votre échange de 15 minutes » | `/devenir-commercial-ia/candidature` |
| `~/devenir-commercial-ia/candidature/_v2027/Corps.tsx:46` | « Un échange de 15 minutes » | idem |
| `src/components/forms/commercial-application/CommercialApplicationWizard.tsx:295` | « votre échange de 15 minutes en visio » (message d'envoi) | idem |
| `src/components/forms/FormulaireFormateurFreelance.tsx:106` | « un échange de 20 minutes » (message d'envoi) | `/carrieres/[slug]/postuler` |

- **Correction :** remplacer le bouton du simulateur par « Réserver un appel », et retirer la durée des autres phrases (« Un échange », « Un échange en visio »).

## Mineur

### M1. Autres classes collées sans espace

| Fichier et ligne | Effet | Quand |
| --- | --- | --- |
| `~/carrieres/_v2027/Corps.tsx:250` | le groupe devait occuper toute la largeur (1304 px, 4 colonnes) ; il reste à 636 px | plus de 4 offres dans une catégorie, à l'ordinateur |
| `src/components/pages-2027/donnees/GabaritDonnees.tsx:103` | au téléphone, l'introduction longue s'affiche en plus de la courte (`css/donnees-privees.css:94` ne s'applique pas) ; à l'ordinateur, la ligne n'est plus bornée à 58 caractères | `/desabonnement`, `/mes-donnees` |
| `src/components/espace-ressources/v2027/Chassis.tsx:69` | colonne à 760 px au lieu de 1040 px | `/mes-ressources`, dès qu'il y a une ressource |
| `~/apporteur-affaires/video/_v2027/Corps.tsx:84` | le héros sombre perd son fond : texte clair sur fond ivoire, donc illisible par endroits | **pas encore visible** : le film `/videos/vsl-apporteur-v1.mp4` n'est pas dans le dépôt. Deviendra bloquant le jour où il est ajouté |
| `~/apporteur-affaires/video/_v2027/Corps.tsx:130` | le bloc « clap » perd tout son style | si la commission affichée n'a pas de mention « à titre indicatif » |
| `~/audit/_v2027/niveau-2027.tsx:53` | aucun pour l'instant : le composant `VisuelHero` n'est appelé nulle part | – |

- **Correction :** ajouter l'espace en tête de chaque variante, puis une règle automatique qui refuse `` `mot${…? "mot" `` dans un `className`.
- **Hors périmètre, même faute :** `src/components/equipe/MethodeCollaborateur.tsx:28` (`etapesetapes-n`) et `src/components/equipe/SectionPersonne.tsx:56` (`vifv2`). À vérifier avec les pages de l'équipe.

### M2. h1 plus petit que le h2 sur d'autres pages

Tailles au téléphone, puis à l'ordinateur, en px. Le plus grand h2 de la page est retenu.

| Page | h1 | h2 | Règle du h1 |
| --- | --- | --- | --- |
| `/secteurs/[secteur]` | 30 / 60 | 31,6 / 72 | `css/secteur-fiche.css:48` |
| `/faq/[slug]` | 30,5 / 60 | 31,6 / 72 | `css/faq-fiche.css:24` |
| `/formations/metiers` | 30,7 / 64 | 31,6 / 72 | `css/formations-metiers.css:45` |
| `/guide-ia` (téléphone seulement) | 28 / 72 | 31,6 / 72 | `css/guide-ia.css:551` |
| `/presse/[slug]` (téléphone seulement) | 28 / 59,2 | 29,6 / 56 | `css/presse-communique.css:36` |
| `/apporteur-affaires/video` (téléphone seulement) | 28,9 / 60 | 29,6 / 56 | `css/apporteur-video.css:52` |
| `/cas-concrets/[slug]` (téléphone seulement) | 28,9 / 57,6 | 29,6 / 56 | `css/cas-concret.css:161` |
| `/cas-concrets/liste/…` (vue filtrée) | 28 / 52 | 29,6 / 56 | `css/cas-concrets.css:270` |
| `/formations/[slug]` | 34 / 56 | 31,6 / 72 | `css/formation-fiche.css:17` |
| `/formations/secteurs` | 34 / 60 | 31,6 / 72 | `css/formations-secteurs.css:20` |
| `/secteurs` | 35,3 / 57,6 | 31,6 / 72 | `css/secteurs.css:120` |
| `/ressources` | 32 / 60 | 31,6 / 72 | `css/glossaire-ressources.css:578` |
| `/ce-que-l-ia-fait/trier-les-e-mails` et `/tableaux-de-bord-sans-excel` | 34 / 60 | 31,6 / 72 | `css/cas-usage-emails.css:37`, `css/cas-usage-tableau.css:37` |
| `/blog/[slug]` | 32 / 62 | 31,6 / 72 | `css/blog.css:868` |
| `/implantations` | 37,1 / 65 | 31,6 / 72 | `css/implantations.css:321` et suivantes |
| `/pour/[public]` | 33,8 / 51,2 | 29,6 / 56 | `css/pour.css:76` |
| `/galerie/[slug]` | 30,5 / 47,5 | 28 / 56 | `css/galerie-fiche.css:943` |
| `/actualites`, `/guides`, `/stack-ia`, `/stack-ia/[tool]`, `/cartographie`, `/connaissances` | 32,3 / 51,8 | 29,6 / 56 | `css/actualites-connaissances.css:588` |
| `/ce-que-l-ia-fait` | 36 / 68 | 31,6 / 72 | `css/cas-usage-hub.css:11` |
| `/implantations/[region]` ⏸, `/[ville]` ⏸, prestation par ville ⏸ | 33,9 / 54,4 | 29,6 / 56 | `css/implantations.css:13`, `css/prestation-ville.css:27` |

L'écart est négligeable (moins de 3 px) sur `/sites-web-augmentes` et ses gabarits (70,4 contre 72) et sur `/charte-editoriale` (49 contre 49,3). Le bandeau d'erreur de `/confirmation/newsletter` a aussi un h1 réduit (54,4 px).

- **Correction :** choisir une seule échelle de h2 (56 ou 72 px à 1440 px), la mettre dans la charte et dans le socle, puis fixer un h1 plancher juste au-dessus.

### M3. h3 plus grand que son h2

- `~/blog/_v2027/Corps.tsx:232` et `:235` : h2 de 16 px, h3 de 24 / 40 px.
- `~/blog/page/[num]/_v2027/Corps.tsx:178` et `:181` : h2 de 16 px, h3 de 20,3 / 31,8 px.
- `~/livres/_v2027/Corps.tsx:137` : au téléphone, h3 de 34,1 px sous un h2 de 29,6 px.
- **Correction :** sur le blog, faire de la petite étiquette un simple paragraphe et du titre d'article un h2 ; sur les livres, plafonner le h3 à 28 px au téléphone.

### M4. Un seul saut de titre

- `~/desabonnement/_v2027/Desabonnement2027.tsx:70` : le message de résultat est un h3 placé juste après le h1 (`niveau={3}`).
- **Correction :** passer `niveau={2}`.

### M5. Marges de section : trois rythmes

Marge haute la plus fréquente par page, téléphone / ordinateur :

| Pages | Marge | Réglage |
| --- | --- | --- |
| Socle (la majorité) | 40 / 61 px | `socle-2027.css` |
| Accueil, sites web, audit, tarifs, secteurs, FAQ, blog, glossaire, ressources, `/pour/…` | 72 / 118 px | `--sec-v` propre à la feuille, ex. `css/accueil.css:2`, `css/audit.css:26`, `css/sites-web.css:7` |
| Journée IA | 88 / 74 px | `css/journee-ia.css:53` et `:77` |

- **Ce qu'on voit :** au téléphone, le vide double en passant d'une page du socle à la Journée IA ; et cette page respire plus au téléphone qu'à l'ordinateur.
- **Correction :** reprendre `--sec-v` du socle, ou inscrire une marge « page d'offre » unique dans le socle.

### M6. Boutons d'une autre hauteur ou d'un autre rayon

| Fichier et ligne | Écart au socle (56 px, 999 px) |
| --- | --- |
| `css/journee-ia.css:109` | bouton principal de 64 px à l'ordinateur |
| `css/apporteur-video-merci.css:263` | bouton principal de 64 px |
| `css/mise-en-place.css:466` | bouton principal de 48 px au téléphone |
| `css/maillage.css:112` | boutons « Commencer par un audit IA » et « Décrire mon besoin » à 44 px, sur les 9 pages de briques |
| `css/carrieres-widget.css:196` | « Voir toutes les offres » à 44 px (widget, gêne moindre) |
| `css/aide.css:580` | « Nous écrire » à 52 px |
| `css/espaces-connectes.css:59` | rayon de 12 px au lieu de 999 px : espace ressources, vérification d'attestation, questionnaire client, portail ⏸ |
| `css/equipe-liens.css:166` | rayon de 12 px : questionnaire et retrait de l'équipe |
| `src/components/ui/button.tsx:64` | formulaires de contact (`/presse`, `/presse/kit-media`, `/audit/demande`, `/demande-devis`, `/interventions/demande`) et `/mes-donnees/export` : 48 px de haut, rayon de 8 px |

- **Correction :** aligner sur 56 px et 999 px ; pour les espaces connectés, soit aligner, soit écrire l'exception dans la charte § 9.

### M7. Cibles tactiles de moins de 44 px au téléphone

Les liens placés dans une phrase et les liens dont toute la carte est cliquable sont écartés.

| Fichier et ligne | Élément | Hauteur |
| --- | --- | --- |
| `src/components/forms/JobApplicationForm.tsx:685` et `:748` | « retirer » (fichier joint) | 16 à 20 px |
| `src/components/forms/DeposerVideos.tsx:162` | « Retirer » | 23 px |
| `src/components/forms/UnifiedContactForm.tsx:1323` | ouverture des détails facultatifs | 20 à 26 px |
| `src/components/portail/SignaturePad.tsx:155` et `:165` | « Effacer et recommencer », « Je préfère signer sans tracer » | 23 px |
| `src/components/careers/WidgetBuilder.tsx:128` et `:274` | « Clair » / « Sombre », « Copier » | 41 et 24 px |
| `src/components/qualiopi/BandeauDepotReclamation.tsx:28` | « Déposer une réclamation » | 29 px |
| `src/components/roi/v2/ReportView.tsx:580` | « Pourquoi ce chiffre » | 37 à 40 px |
| `src/components/booking/CalendlySlotPicker.tsx:387` | jour du calendrier | 40 × 40 px |
| `src/components/pages-2027/offres/PliTel.tsx:20` | « Plus de questions » sur `/formations/secteurs` (voir M8) | 29 px |
| `src/components/pages-2027/socle/PartageArticle.tsx:25` | lien « X » : 44 px de haut mais 10 px de large | – |

- **Correction :** ajouter `min-height: 44px` (et `min-width: 44px` pour « X »).

### M8. Classes sans style qui se voient

- **`tel-pli` sur `/formations/secteurs`** (`src/components/pages-2027/offres/PliTel.tsx:19`) : la règle n'est que dans `css/formations-metiers.css:638`, que cette page ne charge pas. « Plus de questions » apparaît en texte brut avec un triangle, à toutes les largeurs. **Correction :** déplacer la règle dans `css/formations-listes.css`.
- **Pas un écart :** `efa-*` et `efb-*` manquent chacun sur une partie de l'espace formateur. `MissionReponseForm.tsx` pose les deux jeux de classes côte à côte, un par habillage ; c'est voulu.
- **`text-espresso`** (`src/components/espace-formateur/BilanFinFormation.tsx:86`, `:108` ; `EvaluationFinaleFormateur.tsx:60` ; `~/espace-formateur/sessions/[id]/page.tsx:566`, `:595`) : cette couleur n'existe pas dans `globals.css`, le texte garde la couleur héritée. **Correction :** `text-mocha`.
- **`bg-canvas`** (`src/components/observatoire/ObservatoireFilters.tsx:41`, `src/components/careers/WidgetBuilder.tsx:301`) et **`bg-surface`** (`~/ressources/barometre-ia-tpe-pme-2027/page.tsx:88`) : couleurs absentes, donc fond transparent. **Correction :** `bg-paper`.

Les autres classes sans style, listées dans le tableau, semblent être de simples repères : je n'ai pas repéré d'effet visible, sans les avoir toutes regardées une à une.

### M9. Couleurs

- **Aucun bleu hors charte dans les feuilles 2027.** Le bleu ciel de `css/partenaires.css:68` à 80 est une dérogation écrite en tête du fichier (encart Systeme.io).
- `src/components/portail/EnqueteEntrepriseForm.tsx:56` à 120 (portail ⏸) : gris Tailwind `gray-*`, légèrement bleutés. Huit autres composants de `src/components/portail` en emploient. **Correction :** `text-fg`, `text-fg-soft`, `border-border` avant d'allumer le portail.
- `css/methodo-transparence.css:412` : `--color-bg-sand` et `--color-ivoire` n'existent pas, le fond déclaré est ignoré. **Correction :** `var(--color-bg)` ou `var(--color-sand)`.
- `css/blog-gabarit-chiffres.css:11`, 69, 86 (`--color-sable`), `css/blog-gabarit-cas.css:62` et `css/blog-gabarit-definition.css:36` (`--color-surface`) : jetons absents, c'est la couleur de secours qui sert. `#f1ece1` est proche du sable de la charte (`#f0e9da`) sans l'être. **Correction :** `var(--color-sand)` et `var(--color-paper)`.

### M10. Mots interdits, hors durées

| Fichier et ligne | Texte | Correction |
| --- | --- | --- |
| `~/ce-que-l-ia-fait/trier-les-e-mails/_v2027/Corps.tsx:819` et `contenu-2027.ts:41` | « le seul prix public » | « le seul prix affiché » |
| `~/ce-que-l-ia-fait/tableaux-de-bord-sans-excel/_v2027/Corps.tsx:866` et `contenu-2027.ts:41` | « le seul prix public » | idem |
| `~/implementation/_v2027/contenu-2027.ts:168` | « Le seul prix public d'Axion-IA.com » | idem |
| `src/content/guide-ia-formulaire.ts:122` (formulaire du guide) | « La lettre d'Axion-IA » | « d'Axion-IA.com » |
| `src/lib/equipe/donnees/consentements.ts:98` (`/equipe/questionnaire/[jeton]`) | « le site d'Axion IA » | texte d'accord versionné : créer une nouvelle version, ne pas retoucher l'ancienne |
| `src/components/partenaires/EncartsParrainage.tsx:95`, 172, 175, 196, 204, 234, 264, 265 (articles de blog) | « offerts » (prime d'un partenaire) | à trancher : ce n'est pas une offre d'Axion-IA.com |

**À trancher aussi**, car ce sont des durées de formulaire et non d'échange : « 3 minutes » (`~/devenir-commercial-ia/candidature/_v2027/Corps.tsx:31`, `~/indeed/_v2027/contenu-2027.ts:42`, `~/indeed/_v2027/visuels.tsx:54`, `~/memo-isere/_v2027/contenu-2027.ts:22`, 25, 32, 63), « 2 minutes » (`~/carrieres/[slug]/postuler/_v2027/Corps.tsx:28`, `src/content/recrutement/vsl-apporteur.ts:49`), « 5 minutes » (`~/questionnaire-barometre-ia-2027/_v2027/contenu-2027.ts:15`, 17, 29, 40, 46), « Une dizaine de minutes » (`~/equipe/questionnaire/[jeton]/page.tsx:53`).

**Non trouvés dans les textes contrôlés :** « Diagnostic IA » affiché, Qualiopi, « interlocuteur unique », « un seul interlocuteur », « tarifs transparents », ETI, « grands groupes », « start-up », taille de l'équipe, date de création.

**Faux positifs écartés :** « minimum garanti » (`~/espace-formateur/remuneration/_v2027/Honoraires.tsx:205`, rémunération d'un formateur) ; « Ce n'est pas une certification » (`~/faq/_v2027/contenu-faq-2027.ts:352`) ; « Diagnostic IA » dans `src/content/offre.ts:34` et `:103` (nom interne) ; « jusqu'à 15 personnes » (taille d'un groupe formé).

### M11. Images et FAQ

- **Images :** aucune balise d'image sans attribut `alt` dans les pages reconstituées.
- **FAQPage :** aucun cas trouvé de `FAQPage` sans questions visibles. L'égalité mot à mot entre le texte affiché et le JSON-LD n'a pas été comparée.

# Tableau par page

Lecture : tailles en px, téléphone / ordinateur, la plus grande de la page pour chaque niveau. « Un par état » : le code contient plusieurs h1, mais un seul s'affiche selon la situation. « Classes sans style » : aucune règle dans les feuilles chargées par la page. Les classes de la carte de France partagée, stylée dans son composant, sont omises, comme les repères techniques. « (variable) » : libellé décidé par les données.

217 lignes. Les écrans internes de `/portail/signer` n'ont pas de titre propre dans les composants 2027 et ne sont pas listés ; `/equipe/williams` ⏸ garde le contenu de l'ancienne fiche et n'a pas été mesurée.

| Page | Feuilles de style | h1 unique | h1 | h2 | h3 | Écart de titres | Bouton principal | Classes sans style |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| /journee-ia | journee-ia, images-service | oui | 26 / 55.8 | 31.6 / 72 | 20 / 28 | h1 < h2 au téléphone ; h1 < h2 à l'ordinateur | Réserver un appel | `avant-t` `sign` `f-dep` `bas` `scene-b` `crop-g` |
| /galerie/[slug] | galerie-fiche, galerie-fiche-vue | oui | 30.5 / 47.5 | 18 / 56 | – | h1 < h2 à l'ordinateur | Voir en grand | `gf-col` |
| /galerie | actualites-connaissances, galerie-guides-stack | oui | 36 / 80 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | – |
| /devenir-commercial-ia | landing-apporteurs | oui | 36 / 80 | 29.6 / 56 | 24 / 24 | – | Devenir collaborateur Axion-IA.com | `lap-carte--premiers-pas` `lap-carte--annee` |
| /devenir-commercial-ia/candidature | candidature-formulaire, apporteur-dossier | oui | 34.8 / 68 | 29.6 / 56 | 24 / 24 | – | Remplir mon dossier | – |
| /charte-editoriale | methodo-transparence, charte-corrections | oui | 32.8 / 49 | 28 / 49.3 | 22 / 24 | h1 < h2 à l'ordinateur | Réserver un appel | `cc-vis` |
| /sites-web-augmentes/* (14 gabarits) | sites-web | oui | 38.6 / 70.4 | 31.6 / 72 | 21.5 / 30.4 | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /sites-web-augmentes | sites-web | oui | 38.6 / 70.4 | 31.6 / 72 | 22 / 22 | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /observatoire-ia | comparatifs-observatoire | oui | 37.8 / 80 | 29.6 / 56 | 22 / 22 | – | Répondre à l’étude | `bg-canvas` |
| /implementation/agents | implementation-famille, implementation-agents, maillage | oui | 34 / 72 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | `p27-mail-mots` `imp-fin` |
| /implementation/crm-erp | implementation-famille, implementation-crm-erp, maillage | oui | 34 / 72 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | `imp-hero--visuel-droite` `p27-mail-mots` `imp-fin` |
| /implementation | mise-en-place, images-service | oui | 40 / 76 | 31.6 / 72 | – | – | Réserver un appel | – |
| /implementation/chatbot | implementation-famille, implementation-chatbot, maillage | oui | 34 / 72 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | `imp-hero--visuel-droite` `p27-mail-mots` `imp-fin` |
| /implementation/par-fonction/[slug] | implementation-famille, implementation-fonction | oui | 30 / 60 | 29.6 / 56 | 20 / 34.6 | – | Réserver un appel | `imp-hero--visuel-droite` `imp-fin` |
| /implementation/par-fonction | implementation-famille, implementation-par-fonction | oui | 34 / 72 | 29.6 / 56 | – | – | Réserver un appel | `imp-hero--visuel-droite` `imp-fin` |
| /implementation/integrations | implementation-famille, implementation-integrations, maillage | oui | 34 / 72 | 29.6 / 56 | 20 / 34.6 | – | Réserver un appel | `imp-hero--visuel-droite` `ig-scene` `p27-mail-mots` `imp-fin` |
| /implementation/processus | implementation-famille, implementation-processus, maillage | oui | 34 / 72 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | `imp-hero--visuel-droite` `p27-mail-mots` `imp-fin` |
| /implementation/structuration | implementation-famille, implementation-structuration, maillage | oui | 34 / 72 | 29.6 / 56 | 20 / 34.6 | – | Réserver un appel | `imp-hero--visuel-droite` `p27-mail-mots` `imp-fin` |
| /implementation/par-techno | implementation-famille, implementation-par-techno | oui | 34 / 72 | 29.6 / 56 | – | – | Réserver un appel | `pt-fl` `imp-fin` |
| /implementation/ia-custom | implementation-famille, implementation-ia-custom, maillage | oui | 34 / 72 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | `imp-hero--visuel-droite` `ic-ex-q` `p27-mail-mots` `imp-fin` |
| /implementation/no-code | implementation-famille, implementation-no-code, maillage | oui | 34 / 72 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | `p27-mail-mots` `imp-fin` |
| /implementation/documents | implementation-famille, implementation-documents, maillage | oui | 34 / 72 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | `imp-hero--visuel-droite` `p27-mail-mots` `imp-fin` |
| /implantations/[region]/departement/[code] | departement | oui | 39.5 / 79.4 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | `dpt-gens` |
| /implantations/[region] ⏸ | implantations | oui | 33.9 / 54.4 | 29.6 / 56 | – | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /implantations/[region]/[ville] ⏸ | implantations | oui | 33.9 / 54.4 | 29.6 / 56 | 20 / 20 | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /implantations | implantations | oui | 37.1 / 65 | 31.6 / 72 | – | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /pour/[public] | secteurs, pour | oui | 33.8 / 51.2 | 29.6 / 56 | 20 / 24 | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /desabonnement | legal, donnees-privees, donnees-scenes | oui | 36 / 68 | – | 20.7 / 28 | – | Retour à l’accueil | `l-hero-tx` `l-introtel-non` |
| /presse/[slug] | presse-communique | oui | 28 / 59.2 | 29.6 / 56 | 18 / 18 | h1 < h2 au téléphone | Contacter la presse | `xtt` |
| /presse | presse | oui | 36 / 80 | 29.6 / 56 | 20.7 / 24 | – | Voir le kit média | – |
| /presse/kit-media | presse | oui | 36 / 80 | 29.6 / 56 | 20 / 24 | – | Voir le kit | – |
| /accessibilite | legal, texte | oui | 36 / 80 | 19.1 / 26 | 18 / 22 | – | aucun | `l-hero-tx` |
| /roi | simulateur | oui | 36.2 / 72 | 31.6 / 72 | 22 / 26 | – | Réserver un appel | `sm-outilsm-outil--ouvert` `texte-infographie` |
| /apporteur-affaires-independant-formation-ia-entreprise | landing-apporteurs | oui | 36 / 80 | 29.6 / 56 | 24 / 24 | – | Devenir collaborateur Axion-IA.com | `lap-carte--premiers-pas` `lap-carte--annee` |
| /vivier-opposition | legal, donnees-privees, donnees-scenes | oui | 36 / 68 | 20.7 / 28 | – | – | Retour à l’accueil | `l-hero-tx` `l-introtel-non` |
| /blog/page/[num] | blog, blog-page | oui | 32 / 72 | 31.6 / 72 | 20.3 / 34 | – | Lire cet article | – |
| /blog/secteur/[slug] | blog, blog-facettes | oui | 32 / 60 | 29.6 / 56 | 17 / 20 | – | Lire le dernier article | `bf-hero--secteur` |
| /blog/[slug] | blog, partenaires | oui | 32 / 62 | 31.6 / 72 | 18 / 23 | h1 < h2 à l'ordinateur | Réserver un appel | `a-main` `tldr-answer` |
| /blog/taille/[slug] | blog, blog-facettes | oui | 32 / 60 | 29.6 / 56 | 17 / 20 | – | Lire le dernier article | `bf-hero--taille` |
| /blog | blog, blog-liste | oui | 36 / 72 | 31.6 / 72 | 24 / 40 | – | Voir les articles plus anciens | – |
| /blog/service/[slug] | blog, blog-facettes | oui | 32 / 60 | 29.6 / 56 | 17 / 20 | – | Lire le dernier article | `bf-hero--service` |
| /blog/categorie/[slug] | blog, blog-rubrique | oui | 32 / 60 | 29.6 / 56 | 20 / 28 | – | Lire le dernier article | `br-offre-q` |
| /blog/categorie | blog, blog-rubriques | oui | 32 / 72 | 31.6 / 72 | – | – | Choisir une rubrique | – |
| /blog/tag/[slug] | blog, blog-facettes | oui | 32 / 60 | 29.6 / 56 | 17 / 20 | – | Lire le dernier article | `bf-hero--tag` |
| /blog/auteur/[slug] | blog, blog-facettes | oui | 32 / 60 | 29.6 / 56 | 17 / 20 | – | Lire le dernier article | `bf-hero--auteur` |
| /mes-donnees/export | legal, donnees-privees, donnees-scenes | oui | 36 / 68 | – | – | – | bouton du composant d’export | `l-hero-tx` |
| /mes-donnees | legal, donnees-privees, donnees-scenes | oui | 36 / 68 | 29.6 / 56 | – | – | Écrire pour exercer un droit | `l-hero-tx` `l-introtel-non` |
| /a-propos | a-propos | oui | 39 / 72 | 29.6 / 56 | 20.8 / 24 | – | Réserver un appel | `apr-hero-t` `apr-carte-t` |
| /indeed | landing-indeed | oui | 35.5 / 68 | 29.6 / 56 | 22 / 26 | – | Compléter mon dossier | – |
| /corrections | methodo-transparence, charte-corrections | oui | 32.8 / 63.4 | 28 / 49.3 | 24 / 24 | – | Signaler une erreur | – |
| /audit/strategique-pme | audit, audit-niveau, maillage | oui | 40 / 76 | 31.6 / 72 | 24 / 33.6 | – | Réserver un appel | `serre` `tel-plus` `p27-mail-mots` |
| /audit/cible | audit, audit-niveau, maillage | oui | 40 / 76 | 31.6 / 72 | 24 / 33.6 | – | Réserver un appel | `an-hero--cible` `serre` `tel-plus` `p27-mail-mots` |
| /audit/demande | audit, audit-demande | oui | 40 / 76 | 31.6 / 72 | 24 / 33.6 | – | formulaire, puis Réserver un appel | `serre` `tel-plus` |
| /audit | audit, images-service | oui | 40 / 76 | 31.6 / 72 | 24 / 30.4 | – | Réserver un appel | `serre` `tel-plus` |
| /podcast | contact-recherche, formulaires, podcast | oui | 36.2 / 76 | 29.6 / 56 | 24 / 28 | – | Demander un tournage | `pc` |
| /transparence | methodo-transparence | oui | 36 / 80 | 29.6 / 56 | 20 / 24 | – | Exercer mes droits | – |
|  | accueil | oui | 39.7 / 74.2 | 32 / 72 | 25.4 / 36 | – | Réserver un appel | `sprite` `pc-journee-ia` `pc-audit` `pc-formations` `gt-tx` `lbl` `pans` `fr-titre` |
| /visibilite-entreprise | contact-recherche, formulaires, visibilite-entreprise | oui | 34 / 64 | 29.6 / 56 | – | – | Réserver un appel | – |
| /not-found.tsx | erreur | oui | 37.8 / 76 | 28 / 48 | – | – | Retour à l’accueil | – |
| /demande-devis | contact-recherche, formulaires, demande-devis | oui | 34 / 72 | 29.6 / 56 | – | – | Décrire mon projet | – |
| /demande-devis/confirmation | contact-recherche, formulaires, demande-devis-confirmation | oui | 44 / 96 | 29.6 / 56 | – | – | Réserver un appel | – |
| /mes-ressources | espaces-connectes, ressources-attestation, pages-usage | oui | 28 / 49 | 24 / 24 | – | – | aucun | `sh-reslarge` `us-tete-tx` |
| /retrouvez | retrouvez | oui | 40 / 80 | 29.6 / 56 | 20 / 20 | – | Voir où nous trouver | `rt-fin-q` |
| /reglement-interieur | legal | oui | 36 / 80 | 29.6 / 56 | – | – | Nous écrire | `l-hero-tx` |
| /politique-deplacement | legal | oui | 36 / 80 | 29.6 / 56 | – | – | Nous écrire | `l-hero-tx` |
| /mentions-legales | legal | oui | 36 / 80 | 29.6 / 56 | – | – | Nous écrire | `l-hero-tx` |
| /rgpd | legal | oui | 36 / 80 | 29.6 / 56 | – | – | Nous écrire | `l-hero-tx` |
| /ressources/barometre-ia-tpe-pme-2027 | glossaire-ressources, ressources | oui | 36 / 80 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | `gr-c--1` |
| /ressources | glossaire-ressources, ressources | oui | 32 / 60 | 31.6 / 72 | 19 / 19 | h1 < h2 à l'ordinateur | Par où commencer | – |
| /simulateur | simulateur-tunnel | oui | 28 / 47.7 | 26 / 32 | 22 / 26 | – | aucun | `sm-hero` `sm-maj` |
| /verifier-attestation/[token] | espaces-connectes, ressources-attestation, pages-usage | oui (un par état) | 34.1 / 56 | 19 / 19 | – | – | Nous écrire | `sh-reslarge` `sh-jetonlarge` |
| /verifier-attestation/[token]/not-found.tsx | espaces-connectes, ressources-attestation, pages-usage | oui (un par état) | 34.1 / 56 | 19 / 19 | – | – | Nous écrire | `sh-reslarge` `sh-jetonlarge` |
| /espace-ressources/connexion | espaces-connectes, ressources-attestation, pages-usage | oui | 34.1 / 56 | – | – | – | Recevoir mon lien | – |
| /espace-ressources | espaces-connectes, ressources-attestation, pages-usage | oui | 28 / 49 | 24 / 24 | – | – | aucun | `us-tete-tx` |
| /politique-confidentialite | legal | oui | 36 / 80 | 29.6 / 56 | – | – | Nous écrire | `l-hero-tx` |
| /glossaire/[slug] | glossaire-ressources, glossaire, glossaire-fiche | oui | 36 / 76 | 31.6 / 72 | – | – | Réserver un appel | – |
| /glossaire | glossaire-ressources, glossaire | oui | 36.7 / 72 | 31.6 / 72 | 20 / 26 | – | Réserver un appel | – |
| /leboncoin | landing-leboncoin | oui | 37 / 72 | 29.6 / 56 | 22 / 26 | – | Compléter mon dossier | `lb` |
| /confirmation | contact-recherche, confirmation | oui | 45.6 / 92 | 29.6 / 56 | – | – | Réserver un appel | – |
| /confirmation/newsletter | formulaires, confirmation-newsletter | oui (un par état) | 37.1 / 68 | 29.6 / 56 | – | h1 < h2 à l'ordinateur | Confirmer mon inscription | `cnl-hero--a-confirmer` `cnl-hero--reussi` |
| /portail/acces-invalide ⏸ | espaces-connectes, portail, pages-usage | oui | 27 / 44 | – | – | – | Recevoir un nouveau lien | – |
| /portail/emarger/[token] ⏸ | espaces-connectes, portail, pages-usage | oui | 27 / 44 | – | – | – | Nous écrire | – |
| /portail/mon-espace/supports ⏸ | espaces-connectes, portail, pages-usage | oui | 28 / 49 | 24 / 24 | – | – | aucun | `us-tete-tx` |
| /portail/mon-espace ⏸ | espaces-connectes, portail, pages-usage | oui | 28 / 49 | 24 / 24 | 17 / 17 | – | Voir mes documents | `us-tete-tx` |
| /portail/mon-espace/mon-compte ⏸ | espaces-connectes, portail, pages-usage | oui | 28 / 49 | 19 / 19 | – | – | aucun | `us-tete-tx` |
| /portail/mon-espace/formations ⏸ | espaces-connectes, portail, pages-usage | oui | 28 / 49 | 24 / 24 | – | – | aucun | `us-tete-tx` |
| /portail/mon-espace/documents ⏸ | espaces-connectes, portail, pages-usage | oui | 28 / 49 | 24 / 24 | – | – | aucun | `us-tete-tx` |
| /portail/presence/[token] ⏸ | espaces-connectes, portail, pages-usage | oui | 27 / 44 | – | – | – | Nous écrire | – |
| /portail/presence/[token] ⏸ | espaces-connectes, portail, pages-usage | oui | 34.1 / 56 | – | – | – | aucun | – |
| /portail/enquete/[token] ⏸ | espaces-connectes, portail, pages-usage | oui | 34.1 / 56 | 27 / 44 | – | – | Nous écrire | – |
| /portail/enquete/[token]/not-found.tsx ⏸ | espaces-connectes, portail, pages-usage | oui | 27 / 44 | – | – | – | Nous écrire | – |
| /portail/demander-acces ⏸ | espaces-connectes, portail, pages-usage | oui | 34.1 / 56 | – | – | – | aucun | – |
| /stack-ia/[tool] | actualites-connaissances, galerie-guides-stack | oui | 32.3 / 51.8 | 29.6 / 56 | 18 / 18 | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /stack-ia | actualites-connaissances, galerie-guides-stack | oui | 32.3 / 51.8 | 29.6 / 56 | 16 / 16 | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /completer-ma-candidature | candidature-formulaire, completer-candidature | oui | 29.6 / 56 | – | – | – | aucun | – |
| /completer-ma-candidature | candidature-formulaire, completer-candidature | oui | 55.4 / 96 | 18 / 18 | – | – | aucun | – |
| /ils-parlent-de-nous/[slug] ⏸ | ils-parlent-de-nous | oui | 34 / 60 | 29.6 / 56 | – | – | lien vers l’intervention | – |
| /ils-parlent-de-nous ⏸ | ils-parlent-de-nous | oui | 36 / 80 | 29.6 / 56 | 20 / 24 | – | Voir la fiche | – |
| /contact | contact-recherche | oui | 36 / 68 | 29.6 / 56 | – | – | aucun | – |
| /cas-concrets | cas-concret, cas-concrets | oui (un par état) | 33.2 / 73.6 | 29.6 / 56 | 21 / 24 | h1 < h2 au téléphone ; h1 < h2 à l'ordinateur | Voir les cas concrets | `ch` `ch-hero-t` `cc-scene--atelier` `ch-tuile--charges-de-personnel` `cc-scene--reunion` `cc-scene--commerce` `cc-appel-t` |
| /cas-concrets/liste/[...filtres] | cas-concret, cas-concrets | oui (un par état) | 33.2 / 73.6 | 29.6 / 56 | 21 / 24 | h1 < h2 au téléphone ; h1 < h2 à l'ordinateur | Voir les cas concrets | `ch` `ch-hero-t` `cc-scene--atelier` `ch-tuile--charges-de-personnel` `cc-scene--reunion` `cc-scene--commerce` `cc-appel-t` |
| /actualites/[slug] | erreur | oui | 37.8 / 76 | – | – | – | Voir les actualités récentes | – |
| /actualites/[slug] | actualites-connaissances | oui | 33.1 / 62 | 29.6 / 56 | 18.2 / 20 | – | Réserver un appel | – |
| /actualites | actualites-connaissances | oui | 32.3 / 51.8 | 29.6 / 56 | 18.2 / 20 | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /diagnostic | contact-recherche, formulaires, diagnostic | oui | 34 / 68 | 29.6 / 56 | 20 / 20 | – | Commencer | `dg-cad--compact` |
| /espace-formateur/connexion | formateur-commun, formateur-porte | oui | 39.5 / 76 | – | – | – | aucun | – |
| /espace-formateur/dossier | espace-formateur, espace-formateur-b, formateur-commun, formateur-dossier | oui | 41.9 / 72 | 22.3 / 30 | 18 / 18 | – | Déposer une pièce | `fo-piece-t` |
| /espace-formateur/remuneration | espace-formateur, espace-formateur-b, formateur-commun, formateur-honoraires | oui | 38.7 / 68 | 22.3 / 30 | 20 / 24 | – | Voir mes relevés | – |
| /espace-formateur | espace-formateur, espace-formateur-b, formateur-commun, formateur-mission-accueil, espace-formateur-a | oui | 28.6 / 44 | – | – | – | aucun | – |
| /espace-formateur | espace-formateur, espace-formateur-b, formateur-commun, formateur-a-faire | oui | 41.9 / 72 | 22.3 / 30 | 19 / 19 | – | (variable) | `fa-carton--zero` |
| /espace-formateur/mission/[token] | espace-formateur-a, formateur-commun, formateur-mission | oui | 36.4 / 68 | 22.3 / 30 | – | – | Répondre à la proposition | `fm-in` `efb-zone` |
| /espace-formateur/sessions/[id] | espace-formateur, espace-formateur-b, formateur-commun, formateur-formation | oui | 26 / 42 | 22.3 / 30 | 17 / 17 | – | Contresigner maintenant | `text-espresso` `efa-carte` `efa-att` `fn-mission` `fn-visio` `fn-participant-c` |
| /espace-formateur/sessions | espace-formateur, espace-formateur-b, formateur-commun, formateur-formations | oui | 41.9 / 72 | – | – | – | aucun | – |
| /espace-formateur/seances/[id] | espace-formateur, espace-formateur-b, formateur-commun, formateur-suivi | oui | 29.3 / 48 | 22.3 / 30 | 16 / 15 | – | aucun | – |
| /espace-formateur/seances | espace-formateur, espace-formateur-b, formateur-commun, formateur-suivis | oui | 35.6 / 64 | 22.3 / 30 | – | – | aucun | – |
| /un-a-un | coaching, images-service | oui | 40 / 76 | 31.6 / 72 | 28 / 35.2 | – | Réserver un appel | `cch-a-m` `cch-a-r` `cch-a-t` `cch-journee` |
| /guides/[slug] | actualites-connaissances, galerie-guides-stack | oui | 33.1 / 62 | 29.6 / 56 | 18.2 / 20 | – | formulaire du guide, puis Réserver un appel | `texte-infographie` |
| /guides | actualites-connaissances, galerie-guides-stack | oui | 32.3 / 51.8 | 29.6 / 56 | 18.2 / 20 | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /cookies | legal | oui | 36 / 80 | 29.6 / 56 | – | – | Nous écrire | `l-hero-tx` |
| /sous-processeurs | legal, texte | oui | 36 / 80 | 29.6 / 56 | 20 / 20 | – | aucun | `l-hero-tx` |
| /interventions/dirigeant-vision-strategique | interventions, interventions-coaching, interventions-vision, maillage | oui | 31 / 60 | 29.6 / 56 | – | – | Réserver un appel | `p27-mail-mots` |
| /interventions/demande | interventions, interventions-demande | oui | 36.2 / 68 | 29.6 / 56 | – | – | Décrire mon besoin | – |
| /interventions/coaching-decouverte | interventions, interventions-coaching, interventions-decouverte, maillage | oui | 34.7 / 72 | 29.6 / 56 | – | – | Réserver un appel | `cd-l-rep` `cd-emporte-t` `p27-mail-mots` |
| /interventions/individuel | interventions, interventions-coaching, interventions-individuel, maillage | oui | 33.1 / 68 | 29.6 / 56 | – | – | Réserver un appel | `p27-mail-mots` |
| /interventions/dirigeants | interventions, interventions-coaching, interventions-dirigeants, maillage | oui | 30.7 / 64 | 29.6 / 56 | – | – | Réserver un appel | `di-cadran--hausse` `di-sens--hausse` `di-sens--baisse` `p27-mail-mots` |
| /livres/[slug] | livre-fiche | oui | 58.9 / 121 | 29.6 / 56 | – | – | Voir le livre sur Amazon | `lvf-bio` |
| /livres | livres | oui | 44.9 / 88 | 29.6 / 56 | 34.1 / 56 | – | Découvrir le livre | – |
| /prix-audit-ia | audit | oui | 40 / 76 | 31.6 / 72 | – | – | Réserver un appel | `tel-plus` |
| /centre-aide/[slug] | aide | oui | 32.5 / 60 | 29.6 / 56 | – | – | Nous écrire | `tldr-answer` |
| /centre-aide | aide | oui | 33.9 / 68 | 29.6 / 56 | – | – | Nous écrire | `ai-liste--liens` |
| /centre-aide/categorie/[slug] | aide | oui | 32.5 / 60 | 29.6 / 56 | – | – | Nous écrire | – |
| /connaissances/page/[num] | connaissances-page, connaissances-visuel | oui | 32.4 / 68 | 29.6 / 56 | 20.3 / 26 | – | Parcourir les fiches | `kp-fl` |
| /connaissances/[slug] | actualites-connaissances, connaissances-visuel | oui | 32 / 56 | 29.6 / 56 | 17.2 / 19 | – | Réserver un appel | `kv-top` `kv-h1--court` |
| /recherche | contact-recherche | oui | 32 / 68 | 29.6 / 56 | 20 / 24 | – | Nous écrire (en bas) | – |
| /memo-isere | memo-isere | oui | 33.9 / 68 | 29.6 / 56 | 22 / 24 | – | Compléter mon dossier | – |
| /apporteur-affaires/commissions | apporteur-commissions | oui | 37.1 / 72 | – | – | – | (variable `LIBELLE_LIEN`) | – |
| /apporteur-affaires | landing-apporteurs | oui | 36 / 80 | 29.6 / 56 | 24 / 24 | – | Devenir collaborateur Axion-IA.com | `lap-carte--premiers-pas` `lap-carte--annee` |
| /apporteur-affaires/video | apporteur-video | oui | 28.9 / 60 | 29.6 / 56 | 26 / 26 | h1 < h2 au téléphone | Devenir apporteur | `avd-heroavd-hero--film` `avd-clapavd-clap--texte` |
| /apporteur-affaires/video/merci | apporteur-video-merci | oui | 36 / 80 | 24.6 / 40 | – | – | Choisir mon créneau | `avm-heroavm-hero--cal` `avm-fil--apres` |
| /formations/metiers | formations, formations-listes, formations-metiers | oui | 30.7 / 64 | 31.6 / 72 | – | h1 < h2 au téléphone ; h1 < h2 à l'ordinateur | Réserver un appel | – |
| /formations/[slug] | formations, formation-fiche | oui | 34 / 56 | 31.6 / 72 | 24 / 33.6 | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /formations | formations, images-service | oui | 40 / 76 | 31.6 / 72 | 24 / 33.6 | – | Réserver un appel | – |
| /formations/secteurs | formations-secteurs, formations, formations-listes | oui | 34 / 60 | 31.6 / 72 | – | h1 < h2 à l'ordinateur | Réserver un appel | `tel-pli` `fm-nuit-in` `fm-nuit-st` `fm-nuit-fen` |
| /cartographie | actualites-connaissances, galerie-guides-stack | oui | 32.3 / 51.8 | 29.6 / 56 | – | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /ce-que-l-ia-fait/trier-les-e-mails | cas-usage-emails | oui | 34 / 60 | 31.6 / 72 | 18 / 21 | h1 < h2 à l'ordinateur | Réserver un appel | `cu-lien--sf` `cu-lien--in` `cu-em-cond` |
| /ce-que-l-ia-fait/veille-appels-d-offres | cas-usage-veille | oui | 34 / 58.6 | 24.6 / 40 | 18 / 21 | – | Réserver un appel | `cu-fin__ec` |
| /ce-que-l-ia-fait | cas-usage-hub | oui | 36 / 68 | 31.6 / 72 | 28 / 40 | h1 < h2 à l'ordinateur | Réserver un appel | `hb-e1` `hb-lire-soon` `mocha` |
| /ce-que-l-ia-fait/tableaux-de-bord-sans-excel | cas-usage-tableau | oui | 34 / 60 | 31.6 / 72 | 18 / 21 | h1 < h2 à l'ordinateur | Réserver un appel | `cu-lien--sf` `cu-lien--in` `cu-tb-cond` |
| /appel/reporter | appel-jeton | oui | 32 / 64 | – | – | – | Retour à l’accueil | – |
| /appel/reporter | appel-jeton | oui | 32 / 64 | – | – | – | aucun | – |
| /appel/reporter | appel-jeton | oui | 32 / 64 | – | – | – | Prendre un nouveau rendez-vous | – |
| /appel/reporter | appel-jeton | oui | 32 / 64 | – | – | – | Confirmer ce nouvel horaire | – |
| /appel | appel, appel-premier-ecran | oui | 37.4 / 68 | 24 / 30 | 16 / 16 | – | Nous écrire | `p1` |
| /appel/confirme | appel-confirme | oui | 36 / 76 | 20 / 24 | – | – | Ouvrir le lien de la visio | `cf` |
| /appel/reserver | appel | oui | 31.2 / 52 | 17 / 18 | – | – | Réserver ce créneau | `f-mot` `i-l` `recap` |
| /appel/annuler | appel-jeton | oui | 32 / 64 | – | – | – | Reprendre un rendez-vous | – |
| /appel/annuler | appel-jeton | oui | 32 / 64 | – | – | – | aucun | – |
| /appel/annuler | appel-jeton | oui | 32 / 64 | – | – | – | Prendre un nouveau rendez-vous | – |
| /appel/annuler | appel-jeton | oui | 32 / 64 | – | – | – | Oui, annuler ce rendez-vous | – |
| /preferences-cookies | legal, preferences-cookies | oui | 36 / 80 | 29.6 / 56 | – | – | aucun | `l-hero-tx` `x-tuile--sable` `bg-bg-soft/50` `hover:bg-bg-soft` |
| /comparaisons/[slug] | comparatifs-observatoire | oui | 37.8 / 80 | 29.6 / 56 | 22 / 30 | – | Voir le tableau | `cx-opt--a` `cx-fort` `cx-lim` |
| /comparaisons | comparatifs-observatoire | oui | 37.8 / 80 | 29.6 / 56 | 20 / 26 | – | Voir les comparatifs | – |
| /secteurs/[secteur] | secteurs, secteur-fiche | oui | 30 / 60 | 31.6 / 72 | – | h1 < h2 au téléphone ; h1 < h2 à l'ordinateur | Réserver un appel | `serre` |
| /secteurs/[secteur]/[activite] ⏸ | secteurs, secteur-fiche | oui | – | 31.6 / 72 | – | – | Réserver un appel | `serre` |
| /secteurs | secteurs | oui | 35.3 / 57.6 | 31.6 / 72 | – | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /reclamations | legal | oui | 36 / 80 | 29.6 / 56 | – | – | Nous écrire | `l-hero-tx` |
| /questionnaire-barometre-ia-2027 | contact-recherche, formulaires, questionnaire-barometre | oui | 34 / 72 | 29.6 / 56 | – | – | Commencer le questionnaire | – |
| /tarifs | tarifs | oui | 40 / 76 | 31.6 / 72 | 18 / 22 | – | Réserver un appel | `t-vis` `prestations` `p-regle` `b12-l` |
| /equipe/questionnaire/[jeton] | equipe-liens | oui (un par état) | 28 / 40 | – | – | – | Envoyer mes réponses | – |
| /equipe/[slug]/contact | equipe-liens | oui | 28 / 40 | 20 / 20 | – | – | Envoyer à Axion-IA.com | – |
| /equipe/retrait/[jeton] | equipe-liens | oui (un par état) | 28 / 40 | – | – | – | Retirer | – |
| /equipe ⏸ | equipe | oui | 36 / 80 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | eq-pers (+ classes de la carte partagée, stylées dans le composant) |
| /guide-ia | guide-ia | oui | 28 / 72 | 31.6 / 72 | 24 / 32 | h1 < h2 au téléphone | formulaire du guide, puis Réserver un appel | – |
| /faq/[slug] | faq | oui | 36.2 / 72 | 31.6 / 72 | 22 / 30 | – | Voir le déroulé | `fq-band--ivoire` |
| /faq/[slug] | faq, faq-fiche | oui | 30.5 / 60 | 31.6 / 72 | 19 / 24 | h1 < h2 au téléphone ; h1 < h2 à l'ordinateur | Réserver un appel | – |
| /faq | faq | oui | 38.6 / 76 | 31.6 / 72 | 21 / 24 | – | Réserver un appel | – |
| /faq/par-thematique/[categorie] | faq, faq-thematique | oui | 34 / 72 | 31.6 / 72 | – | – | Lire les réponses | `fh-hero--sujet` |
| /faq/par-thematique | faq, faq-thematique | oui | 34 / 72 | 31.6 / 72 | – | – | Choisir un sujet | – |
| /avis/secteur/[secteur] | avis-famille, avis-facette | oui | 33.6 / 72 | 29.6 / 56 | 20 / 36 | – | Réserver un appel | – |
| /avis/[slug] | avis-famille, avis-fiche | oui | 32 / 64 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | – |
| /avis/charte | avis-famille, avis | oui | 33.6 / 72 | 29.6 / 56 | 20 / 24 | – | Déposer un avis | `av-tuiles` |
| /avis/departement/[code] | avis-famille, avis-facette | oui | 33.6 / 72 | 29.6 / 56 | 20 / 36 | – | Réserver un appel | – |
| /avis/donner/[id]/[jeton] | avis-jeton | oui | 32 / 60 | – | – | – | Nous écrire | `avj-etat--merci` |
| /avis/donner/[id]/[jeton] | avis-jeton | oui | 36 / 76 | – | – | – | aucun | `avj--client` |
| /avis/ville/[ville] | avis-famille, avis-facette | oui | 33.6 / 72 | 29.6 / 56 | 20 / 36 | – | Réserver un appel | `avq-hero--ville` |
| /avis | avis-famille, avis | oui | 33.6 / 72 | 29.6 / 56 | – | – | Déposer un avis | – |
| /avis | avis-famille, avis | oui | 33.6 / 72 | 29.6 / 56 | 20 / 24 | – | Déposer un avis | – |
| /avis/collaborateur/[id]/[jeton] | avis-jeton | oui | 32 / 60 | – | – | – | Nous écrire | `avj-etat--merci` |
| /avis/collaborateur/[id]/[jeton] | avis-jeton | oui | 36 / 76 | – | – | – | aucun | – |
| /avis/service/[service] | avis-famille, avis-facette | oui | 33.6 / 72 | 29.6 / 56 | 20 / 36 | – | Réserver un appel | – |
| /avis/deposer | avis-famille, avis | oui | 33.6 / 72 | 29.6 / 56 | – | – | aucun | – |
| /carrieres/[slug] | carrieres, carriere-offre | oui | 33.2 / 68 | 29.6 / 56 | 24 / 24 | – | Postuler | – |
| /carrieres/[slug]/postuler | candidature-formulaire, carriere-postuler | oui | 33.3 / 64 | – | – | – | aucun | – |
| /carrieres/candidature-spontanee | candidature-formulaire, candidature-spontanee | oui | 33.3 / 64 | – | – | – | aucun | – |
| /carrieres/widget-builder | candidature-formulaire, carrieres-widget-builder | oui | 34.8 / 72 | 29.6 / 56 | 24 / 24 | – | Générer mon code | `bg-canvas` |
| /carrieres | carrieres | oui | 35.6 / 72 | 29.6 / 56 | 24 / 32 | – | Voir les offres | `car-groupecar-groupe--large` `car-groupe` `car-fr-t` |
| /carrieres/widget | carrieres, carrieres-widget | oui | – | – | – | – | Voir toutes les offres | – |
| /methodologie | methodo-transparence | oui | 36 / 80 | 29.6 / 56 | 20 / 24 | – | Réserver un appel | `mt-detail` |
| /plan-du-site | plan-du-site | oui | 34 / 64 | 29.6 / 56 | 22 / 22 | – | Réserver un appel | `pd-fin-q` |
| /candidature/supprimer | candidature-formulaire, candidature-supprimer | oui | 33.3 / 64 | – | – | – | Retour à l’accueil | `csu-chemise--vide` |
| /candidature/supprimer | candidature-formulaire, candidature-supprimer | oui | 33.3 / 64 | – | – | – | Retour à l’accueil | `csu--inconnu` `csu-chemise--inconnu` `csu-suite` |
| /candidature/supprimer | candidature-formulaire, candidature-supprimer | oui | 33.3 / 64 | – | – | – | Retour à l’accueil | `csu--ferme` `csu-chemise--ferme` `csu-suite` |
| /candidature/supprimer | candidature-formulaire, candidature-supprimer | oui | 33.3 / 64 | – | – | – | Supprimer définitivement ma candidature | `csu--plein` `csu-chemise--plein` `csu-ecrire` |
| /conditions-generales | legal | oui | 36 / 80 | 29.6 / 56 | – | – | Nous écrire | `l-hero-tx` |
| (hors locale) /questionnaire/[id]/[jeton]/not-found.tsx | espaces-connectes, ressources-attestation, questionnaire-client | oui | 33.9 / 52 | – | – | – | Nous écrire | – |
| (hors locale) /questionnaire/rappels/[id]/[jeton] | espaces-connectes, ressources-attestation, questionnaire-client | oui (un par état) | 16 / 16 | – | – | – | Ne plus recevoir de rappel | `qr` `qr-fait` `qr-fig` `qr-ill` `qr-t` `qr-tag` `qr-h` `qr-l` `qr-lien` `qr-micro` `qr-err` `qr-form` |
| (hors locale) /questionnaire/rappels/[id]/[jeton]/not-found.tsx | espaces-connectes, ressources-attestation, questionnaire-client | oui | 33.9 / 52 | – | – | – | Nous écrire | – |
| (hors locale) /apporteur/dossier/retrouver | landings-portes | oui | 36 / 80 | – | – | – | aucun | – |
| (hors locale) /tour-france-ia ⏸ | landing-tour | oui | 30.7 / 64 | 29.6 / 56 | 22 / 28 | – | Envoyer ma demande | `tf-carte-c--places` |
| (hors locale) /maintenance | erreur | oui | 36 / 80 | – | – | – | Réessayer | – |
| /connaissances | actualites-connaissances, connaissances-visuel | oui | 32.3 / 51.8 | 29.6 / 56 | 20.3 / 26 | h1 < h2 à l'ordinateur | Chercher | – |
| (gabarit prestation-ville) ⏸ | prestation-ville | oui | 33.9 / 54.4 | 29.6 / 56 | – | h1 < h2 à l'ordinateur | Réserver un appel | – |
| /cas-concrets/[slug] | cas-concret | oui | 28.9 / 57.6 | 29.6 / 56 | 20 / 24 | h1 < h2 au téléphone | Réserver un appel | `cc-scene--bureau` `cc-gain-t` `cc-sit--scene` `cc-moyen--frise` `cc-moyen-t` `cc-etapes-b` `cc-appel-t` `cc-signature` |
| /cas-concrets/[slug] | cas-concret | oui | 28.9 / 57.6 | 29.6 / 56 | 20 / 24 | h1 < h2 au téléphone | Réserver un appel | `cc-scene--bureau` `cc-gain-t` `cc-deuxj` `cc-sit--scene` `cc-moyen--chaine` `cc-moyen-t` `cc-etapes-b` `cc-appel-t` `cc-signature` |
| /cas-concrets/[slug] | cas-concret | oui | 28.9 / 57.6 | 29.6 / 56 | 20 / 24 | h1 < h2 au téléphone | Réserver un appel | `cc-scene--bureau` `cc-gain-t` `cc-sit--scene` `cc-moyen-t` `cc-etapes-b` `cc-appel-t` `cc-signature` |
| /cas-concrets/[slug] | cas-concret | oui | 28.9 / 57.6 | 29.6 / 56 | 20 / 24 | h1 < h2 au téléphone | Réserver un appel | `cc-scene--bureau` `cc-gain-t` `cc-meme` `cc-sit--scene` `cc-moyen--bento` `cc-moyen-t` `cc-etapes-b` `cc-appel-t` `cc-signature` |
| /cas-concrets/[slug] | cas-concret | oui | 28.9 / 57.6 | 29.6 / 56 | 20 / 24 | h1 < h2 au téléphone | Réserver un appel | `cc-scene--bureau` `cc-gain-t` `cc-ecart` `cc-sit--scene` `cc-moyen--colonnes` `cc-moyen-t` `cc-etapes-b` `cc-appel-t` `cc-signature` |

# Libellés différents pour une même action

**Prendre contact par téléphone ou visio (`/fr/appel`).** Le libellé de référence est « Réserver un appel » (`src/components/nav/v2027/nav-registre.ts:289`), repris presque partout. Écarts :

| Libellé | Où |
| --- | --- |
| « Réserver un appel (gratuit) » | `src/components/forms/UnifiedContactForm.tsx:807`, après envoi du formulaire |
| « En parler vingt minutes » | `src/components/roi/v2/ReportView.tsx:782` (voir B4) |
| « Réserver un appel avec Axion-IA.com » | `src/components/equipe/hub-maquette/CarteHub.tsx:285` ⏸ |
| « Vous préférez parler ? Réserver un appel » | `~/recherche/_v2027/contenu-2027.ts:105` (lien) |
| « Reprendre un rendez-vous » | `~/appel/_v2027/EcransAnnuler.tsx:135` |
| « Prendre un nouveau rendez-vous » | `~/appel/_v2027/EcransAnnuler.tsx:196`, `~/appel/_v2027/EcransReporter.tsx:257` et `:314` |

Proposition : « Réserver un appel » partout, et un seul libellé après une annulation, « Prendre un nouveau rendez-vous ».

**Devenir apporteur d'affaires.**

| Libellé | Où |
| --- | --- |
| « Compléter mon dossier » | `/indeed`, `/leboncoin`, `/memo-isere` |
| « Remplir mon dossier » | `/devenir-commercial-ia/candidature` (`Corps.tsx:250`) |
| « Devenir apporteur » | `/apporteur-affaires/video` (`src/content/recrutement/vsl-apporteur.ts:47`) |
| « Devenir collaborateur Axion-IA.com » | `/devenir-commercial-ia`, `/apporteur-affaires` et la page annexe (`~/devenir-commercial-ia/_v2027/contenu-2027.ts:17`) ; `/equipe` ⏸ (`~/equipe/_v2027/Corps.tsx:234`) |

Proposition : « Compléter mon dossier » pour tout bouton qui ouvre le dossier.

**Écrire une demande.**

| Libellé | Où |
| --- | --- |
| « Nous écrire » | pages légales, aide, erreurs, recherche |
| « Écrire un message » | `~/visibilite-entreprise/_v2027/contenu-2027.ts:32` |
| « Décrire mon besoin » | pages de briques, `/interventions/demande` |
| « Décrire mon projet » | `~/demande-devis/_v2027/contenu-2027.ts:24` |

Proposition : « Nous écrire » pour un message libre, « Décrire mon besoin » pour une demande de devis.

**Postuler.** « Postuler » et « Postuler maintenant » sur la même fiche d'offre (`~/carrieres/[slug]/_v2027/Corps.tsx:83`). Proposition : « Postuler ».
