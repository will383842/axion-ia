# Organisation de l'espace apporteur : plan (09/12/2026, gardien Web Vitals, pour eq-architecte-systeme)

Code lu sur `origin/main` le 09/12 (+ diff des PR ouvertes #3355 et #3356). Aucun fichier de code modifié.
Références : `PLAN-CENTRE-SUPPORTS.md`, `PALETTES-FICHES.md`, `VERIFICATION-LOI-IA.md`, maquettes `maquettes\S02..S17`.
Décisions de Will déjà prises et respectées ici (ne pas redemander) : mention 8 pt « Apporteur d'affaires indépendant Axion-IA.com » gardée au pied des fiches et de la carte ; seul prix = Journée IA ; Loi IA vérifiée par Claude (pas d'avocat) ; une fiche pour tous les publics ; « Rejoindre le réseau » pas en V1 ; corps 18-20 px, H1 36-56 ; allumage des cartes et des fiches dès que fini, après tests UI.

---

## 1. Cartographie de l'espace actuel

Dossier : `src/app/apporteur/dossier/[id]/[jeton]/` ; menu : `EspaceCadre.tsx` + `textes-espace.ts` ; accueil : `_vues/VueAccueil.tsx`.

### 1.1 Menu (dossier signé, tous interrupteurs allumés)
| Ordinateur (colonne mocha, 260 px) | Téléphone, barre du bas | Téléphone, en-tête (icônes sans texte) |
|---|---|---|
| Accueil, Entreprises, Ma page, Commissions, Stats, Challenge, Documents, [Supports si #3356], Factures, Aide = **jusqu'à 10 entrées** | Accueil, Entreprises, Commissions, Stats, Challenge, Documents = **6 cases**, libellés **11 px**, deux rangées sous 360 px | Factures, Ma page, Aide, Quitter |

Pages hors menu : `/outils` (outils de communication, atteint seulement par « Documents »), `/commissions` (grille), `/demandes` (rappels), `/challenge/reglements`, `/avenant`, `/ma-page/*`.

### 1.2 Première chose vue à l'arrivée (signé)
H1 « Bonjour Prénom » (28 px) → alertes éventuelles (préavis, vigilance, pièces) → bloc terracotta « Une entreprise à nous présenter ? » + « + Déclarer une entreprise » → 4 vignettes (Prochain virement, Entreprises suivies, Versé sur 12 mois, Prochain rendez-vous), toutes « — » le premier jour → graphique « Versé ces 6 derniers mois » (vide) → Dernières nouvelles (« Aucune entreprise déclarée ») → encart challenge → Ma page → compte bancaire → lien du contrat.

### 1.3 Frictions relevées
1. **Trop d'entrées** : 10 sur ordinateur, 6 + 4 icônes sur téléphone. Trois entrées parlent d'argent (Commissions, Stats, Factures) et une quatrième page (`/commissions`, la grille) est hors menu.
2. **Les supports sont cachés** : sur téléphone, « Supports » (#3356) n'est pas dans la barre du bas, on y arrive par « Documents » ; « Mes outils de communication » n'est dans aucun menu.
3. **Icônes sans texte** sur téléphone (Factures, Ma page, Aide) : il faut deviner ; WCAG 2.5.3 respecté par `aria-label`, mais pas lisible pour un débutant.
4. **Jargon / libellés secs** : « Stats », « Challenge », « Documents » (fourre-tout : contrat, guide, livret, charte, outils), « Dernières nouvelles » (ce sont des états de déclarations).
5. **Premier jour vide** : 4 tirets et un graphique vide ; rien ne dit quoi faire après avoir déclaré (remettre une fiche, commander ses cartes).
6. **Une seule action** à l'accueil (déclarer) ; « remettre une fiche » et « commander mes cartes » n'existent pas à l'accueil.
7. **Tailles** : corps 16-17 px, libellés du bas 11 px, H1 28 px, contraire à la décision du 08/12 (corps 18-20 px, H1 36-56).
8. **Marque** : « AXION·IA » dans la colonne, titres d'onglet « — Axion-IA » (`outils/page.tsx`) : règle d'or « Axion-IA.com ».
9. **Compte bancaire** en bas de l'accueil : utile une fois, encombrant ensuite.
10. **Guide de démarrage** et **livret d'accueil** côte à côte dans « Documents » : deux documents « pour commencer », lequel lire ?

---

## 2. Organisation idéale

### 2.1 Principes
- **5 entrées au plus**, les mêmes sur téléphone et ordinateur, chacune un verbe ou un « Mes ».
- **Mobile d'abord** : barre du bas 4 cases (≥ 80 px chacune à 320 px) + « Mon compte » en haut avec un texte visible.
- **Une page = une question** : « Que faire ? » (Accueil), « Qui ai-je présenté ? » (Mes entreprises), « Que remettre, que lire, quoi imprimer ? » (Mes supports), « Combien, quand ? » (Mes commissions), « Mes papiers et réglages » (Mon compte).
- **Aucune adresse ne change** : on regroupe dans le menu, les routes existantes restent (liens des e-mails déjà envoyés).
- Charte : terracotta/brique `#b23f16`, mocha `#2a2520`, ivoire `#faf8f3`, safran ; aucun bleu ; corps 18 px, H1 36 px téléphone / 44 px ordinateur ; cibles ≥ 48 px ; focus visible.
- Vocabulaire interface : « vous », « entreprise », « client » ; jamais « indépendant », « mise en relation », « freelance », « agent commercial », aucun « ! ». Côté fiches clients : la personne se présente en « collaborateur Axion-IA.com » ; le statut n'apparaît qu'en mention 8 pt (décision du 09/12).

### 2.2 Arborescence cible
```
Accueil                      /                      (Que voulez-vous faire ?)
Mes entreprises              /entreprises           (déclarer + suivi ; #declarer)
Mes supports                 /supports              (3 familles, recherche, pack de départ)
  ├ À remettre à un client   /supports#remettre     S02, S03, S05..S10 (+S04 dès corrigée)
  ├ Pour moi                 /supports#pour-moi     S11 aide-mémoire, S17 Comment je suis payé,
  │                                                 guide de démarrage, mes outils en ligne (/outils)
  └ À imprimer               /supports#imprimer     carte de visite, pack de départ, guide de commande,
                                                    affiche du challenge du mois (si allumé)
Mes commissions              /mes-commissions       sous-onglets (liens simples) :
  ├ À venir et versé         /mes-commissions
  ├ Mes factures             /factures
  ├ Mon année en chiffres    /stats
  └ La grille                /commissions
Mon compte (en haut)         /documents             Ma page sur le site (/ma-page), Mes documents
                                                    (contrat, avenant, fiche des commissions, livret,
                                                    charte), Mon compte bancaire, Aide (/aide),
                                                    Se déconnecter
Challenge du mois            /challenge             plus dans le menu : encart à l'accueil + affiche
                                                    dans « À imprimer » (si APPORTEUR_CHALLENGES_ESPACE_ENABLED)
```
Si `mesCommissionsActive()` est faux : « Mes commissions » disparaît (3 cases en bas). Si ni `APPORTEUR_CARTE_VISITE_ENABLED` ni `APPORTEUR_SUPPORTS_FICHES_ENABLED` : « Mes supports » disparaît et « Mes outils en ligne » / guide restent dans « Mon compte ».

### 2.3 Libellés exacts du menu (`textes-espace.ts`)
| Clé | Ordinateur | Téléphone (barre du bas) |
|---|---|---|
| accueil | Accueil | Accueil |
| entreprises | Mes entreprises | Entreprises |
| supports | Mes supports | Supports |
| commissions | Mes commissions | Commissions |
| compte | Mon compte | Compte (en-tête, texte visible + initiale) |
| marque | Axion-IA.com | Axion-IA.com |
Libellés du bas : 13 px dès 360 px, 12 px en dessous, jamais d'icône seule.

---

## 3. Écran d'accueil

### 3.1 Schéma (téléphone 360 px)
```
┌──────────────────────────────────────┐
│ Axion-IA.com              (W) Compte │  en-tête mocha, 56 px fixe
├──────────────────────────────────────┤
│ Bonjour Prénom                       │  H1 36 px
│                                      │
│ ┌ À faire maintenant ───────────────┐│  SEULEMENT s'il y a quelque chose,
│ │ • Un avenant attend votre accord →││  3 lignes au plus, fond pêche,
│ │ • Déposez votre Kbis            → ││  ordre : avenant, pièces, IBAN,
│ │ • Ajoutez votre compte bancaire → ││  rappel demandé, préavis (info)
│ └───────────────────────────────────┘│
│                                      │
│ Que voulez-vous faire ?              │  H2 24 px
│ ┌──────────────────────────────────┐ │
│ │ + Déclarer une entreprise        │ │  terracotta plein, 64 px (action n°1)
│ │   Quelques champs, 2 minutes.    │ │
│ └──────────────────────────────────┘ │
│ ┌────────────────┐┌────────────────┐ │
│ │ Remettre une   ││ Commander mes  │ │  ivoire + bord, 96 px fixes
│ │ fiche          ││ cartes et      │ │
│ │ à un client    ││ fiches         │ │
│ └────────────────┘└────────────────┘ │
│ ┌──────────────────────────────────┐ │
│ │ Voir mes commissions             │ │
│ │ Prochain virement : 1 240 € HT,  │ │  (le chiffre remplace la vignette)
│ │ le 15 janvier                    │ │
│ └──────────────────────────────────┘ │
│                                      │
│ ┌ Votre premier jour · 3 minutes ───┐│  tant qu'aucune entreprise déclarée
│ │ 1. Lisez votre aide-mémoire  1 min││
│ │ 2. Téléchargez le pack de départ  ││
│ │ 3. Déclarez une première entrep.  ││  coché (✓ Fait) dès 1 déclaration
│ └───────────────────────────────────┘│
│                                      │
│ Où en sont mes entreprises           │  3 dernières, état en pastille
│  Boulangerie X     Rendez-vous pris  │
│  Voir toutes mes entreprises →       │
│                                      │
│ [encart challenge du mois]           │  si allumé
├──────────────────────────────────────┤
│ Accueil Entreprises Supports Commiss.│  barre du bas, 64 px fixe
└──────────────────────────────────────┘
```
Ordinateur (≥ 900 px) : même ordre ; les 4 actions sur une rangée (déclarer en double largeur), « Premier jour » à droite d'« Où en sont mes entreprises ».
Retirés de l'accueil : graphique 6 mois et vignettes « Versé sur 12 mois » / « Entreprises suivies » (→ Mes commissions et Mes entreprises), compte bancaire (→ Mon compte, avec rappel dans « À faire maintenant » s'il manque), lien du contrat (→ Mon compte). « Prochain rendez-vous » devient une ligne dans « Où en sont mes entreprises ».

### 3.2 Textes exacts de l'accueil
- H1 : `Bonjour {prénom}`
- `À faire maintenant`
  - `Un avenant à votre contrat attend votre accord` → /avenant
  - `Déposez votre {pièce}` (Kbis, attestation de vigilance…) → ancre du dépôt
  - `Ajoutez votre compte bancaire pour recevoir vos virements` → /documents#compte
  - `Une entreprise vous a demandé un rappel` → /demandes
  - info sans lien : `Votre contrat prend fin le {date}.`
- H2 `Que voulez-vous faire ?`
  - `Déclarer une entreprise` / sous-texte `Quelques champs, environ 2 minutes.`
  - `Remettre une fiche à un client` / `Une page claire à imprimer ou à envoyer.` → /supports#remettre
  - `Commander mes cartes et fiches` / `Vos cartes de visite à votre nom, prêtes pour l'imprimeur.` → /supports#imprimer
  - `Voir mes commissions` / `Prochain virement : {montant} HT, le {date}` ou `Aucun virement prévu pour le moment.` → /mes-commissions
- `Votre premier jour · 3 minutes`
  - `1. Lisez votre aide-mémoire (1 minute)` → PDF S11
  - `2. Téléchargez votre pack de départ` → PDF pack
  - `3. Déclarez une première entreprise` → /entreprises#declarer ; une fois faite : `✓ Fait`
- `Où en sont mes entreprises` / vide : `Vous n'avez encore déclaré aucune entreprise. Commencez par une que vous connaissez bien.` / lien `Voir toutes mes entreprises`
- Console (lecture seule) : chaque action devient `ActionReservee` comme aujourd'hui.

### 3.3 Règles d'affichage des 4 actions
| Action | Visible si |
|---|---|
| Déclarer une entreprise | toujours (dossier signé, hors mode restreint) |
| Remettre une fiche | `APPORTEUR_SUPPORTS_FICHES_ENABLED` et ≥ 1 fiche `valideeParWill` |
| Commander mes cartes et fiches | `APPORTEUR_CARTE_VISITE_ENABLED` ou fiches allumées |
| Voir mes commissions | `mesCommissionsActive()` |
Mode restreint et dossier non signé : écrans actuels inchangés (vigilance seule / parcours de signature en 4 étapes).

### 3.4 Parcours « premier jour » (≤ 3 minutes, chronométré en test UI)
0:00 ouvre le lien de l'e-mail → voit « Que voulez-vous faire ? » et la carte « Votre premier jour ».
0:20 ouvre l'aide-mémoire S11 (1 page) → 1:20 revient, télécharge le pack de départ (1 PDF) → 1:40 « Commander mes cartes » : aperçu de sa carte + guide de commande → 2:30 « Déclarer une entreprise » (si une entreprise en tête) ou s'arrête là. Aucun champ obligatoire avant la déclaration, aucune vidéo, aucun tutoriel bloquant.

---

## 4. Écran « Mes supports »

### 4.1 Schéma (téléphone 360 px)
```
┌──────────────────────────────────────┐
│ Mes supports                         │  H1 36 px
│ Ce que vous remettez, ce qui vous    │  18 px, 1 phrase
│ aide, ce que vous imprimez.          │
│ [À remettre] [Pour moi] [À imprimer] │  3 ancres en pastilles, 48 px
│ ┌──────────────────────────┐┌──────┐ │
│ │ Chercher une fiche       ││  OK  │ │  <form method="get"> natif, sans JS
│ └──────────────────────────┘└──────┘ │
│                                      │
│ ┌ Recommandé pour commencer ────────┐│  fond pêche, bord terracotta
│ │ [mini]  Pack de départ            ││
│ │         Les 4 fiches les plus     ││
│ │         utiles en un seul PDF.    ││
│ │  [ Télécharger le pack (PDF) ]    ││  seul bouton plein de l'écran
│ └───────────────────────────────────┘│
│                                      │
│ À remettre à un client               │  H2 + id="remettre"
│ ┌───────────────────────────────────┐│
│ │[mini 96×128] Tous nos services    ││  carte fiche, hauteur fixe
│ │  Quand : premier contact, besoin  ││
│ │  encore flou.                     ││
│ │  Pour qui : toute entreprise      ││
│ │  A4 · 1 page                      ││
│ │  [ Télécharger le PDF ]           ││  bouton contour terracotta
│ └───────────────────────────────────┘│
│  … S03, S05, S06, S07, S08, S09, S10 │
│                                      │
│ Pour moi                             │  id="pour-moi", bandeau mocha
│ « À garder pour vous, à ne pas       │
│   remettre aux clients. »            │
│  Aide-mémoire · Comment je suis payé │
│  · Guide de démarrage · Mes outils   │
│    en ligne                          │
│                                      │
│ À imprimer                           │  id="imprimer"
│  Ma carte de visite (aperçu + 3 PDF) │  contenu de #3356, replié <details>
│  Pack de départ                      │
│  ▸ Commander chez un imprimeur       │  <details> : guide pas à pas
│  ▸ Imprimer chez moi (A4)            │
│  Affiche du challenge du mois        │  si allumé
└──────────────────────────────────────┘
```
Ordinateur : fiches en grille 2 colonnes (≥ 900 px), 3 colonnes (≥ 1 200 px).

### 4.2 Catalogue : « Quand l'utiliser » et « Pour qui » (textes exacts, `supports/catalogue.ts`)
| Id | Titre affiché | Quand l'utiliser | Pour qui | Format |
|---|---|---|---|---|
| S02 | Tous nos services en une page | Premier contact, quand le besoin est encore flou. | Toute entreprise | A4 · 1 page |
| S03 | La Journée IA | L'entreprise veut commencer concrètement, en une journée. | Dirigeants de TPE et PME | A4 · 1 page |
| S04 | La loi européenne sur l'IA | Le dirigeant s'inquiète de ses obligations. | Toute entreprise qui utilise l'IA | A4 · 1 page |
| S05 | Former vos équipes à l'IA | Les équipes veulent apprendre sur leurs vrais dossiers. | Dirigeants, responsables RH | A4 · 1 page |
| S06 | L'audit IA | L'entreprise veut savoir par où commencer. | Dirigeants, direction des systèmes d'information | A4 · 1 page |
| S07 | Mettre l'IA au travail | Un projet précis existe déjà : assistant, documents, outils. | Dirigeants, responsables métiers | A4 · 1 page |
| S08 | Dirigeants : accompagnement et conférences | Le dirigeant veut une vision claire ou une conférence. | Dirigeants, comités de direction | A4 · 1 page |
| S09 | Sites web augmentés par l'IA | L'entreprise vend ou répond en ligne. | Commerces en ligne, sites vitrines | A4 · 1 page |
| S10 | Prochaine étape | À laisser après un échange, pour proposer le diagnostic gratuit. | Toute entreprise rencontrée | A5 · 1 page |
| S11 | Mon aide-mémoire | Avant un rendez-vous, pour savoir quoi dire et ne pas dire. | Vous seul | A4 · 1 page |
| S17 | Comment je suis payé | Pour comprendre le chemin de l'encaissement au virement. | Vous seul | A4 · 1 page |
| — | Guide de démarrage | Une fois, pour tout comprendre. | Vous seul | PDF existant `/guide` |
| S13 | Mes outils en ligne | Pour parler d'Axion-IA.com sur vos réseaux. | Vous seul | page `/outils` |
| S01 | Ma carte de visite | À commander une fois, à donner partout. | À imprimer | 85 × 55 mm |
| — | Pack de départ | Pour démarrer : S02 + S03 + S10 + S11. | À imprimer | A4, 4 pages, 1 PDF |
| S12 | Affiche du challenge du mois | À afficher ou partager pendant le mois. | À imprimer | existant |
Mots-clés de recherche (exemples) : S03 « journée, atelier, formation sur place, prix » ; S04 « loi, règlement, obligations, conformité » ; S06 « audit, diagnostic, par où commencer » ; S09 « site, chatbot, boutique ». Le « Livret d'accueil », la « fiche des commissions », le contrat et la charte restent dans « Mon compte › Mes documents » (papiers contractuels, pas des supports).

### 4.3 Règles de la carte fiche
- Miniature WebP statique (générée au build depuis la maquette, 192 × 256 réels, affichée 96 × 128), `width`/`height` explicites, `loading="lazy"` sauf les 2 premières ; `alt` = titre de la fiche.
- **Un seul bouton** : `Télécharger le PDF` (le PDF s'ouvre dans un nouvel onglet, il se lit et s'imprime depuis le lecteur du téléphone). Pas de second bouton « Imprimer ».
- Pastille « Pour vous seul » sur S11, S17, guide, outils (jamais remis par erreur).
- La palette de la personne s'applique au PDF (règle du 09/12 : identité Axion-IA.com gardée, palette personnelle en accent).

### 4.4 Textes exacts de « Mes supports »
- H1 `Mes supports` ; intro `Ce que vous remettez, ce qui vous aide, ce que vous imprimez.`
- Pastilles : `À remettre` · `Pour moi` · `À imprimer`
- Recherche : libellé `Chercher une fiche`, bouton `OK`, exemple dans le champ `journée, formation, audit…`
- Pack : titre `Pack de départ`, badge `Recommandé pour commencer`, texte `Les 4 fiches les plus utiles en un seul PDF : tous nos services, la Journée IA, prochaine étape et votre aide-mémoire.`, bouton `Télécharger le pack (PDF)`
- H2 `À remettre à un client` / sous-titre `Votre nom, votre téléphone et votre QR code sont déjà sur chaque fiche.`
- H2 `Pour moi` / sous-titre `À garder pour vous, à ne pas remettre aux clients.`
- H2 `À imprimer` / sous-titre `Vos cartes de visite et vos fiches, prêtes pour un imprimeur ou pour votre imprimante.`
- `<details>` `Commander chez un imprimeur en ligne` : les 5 étapes de #3356 ; nommer Vistaprint en exemple : `Par exemple chez Vistaprint, ou chez l'imprimeur de votre choix.` (pas de lien d'affiliation, pas de prix).
- `<details>` `Imprimer chez moi` : `Papier A4 blanc de 90 g ou plus, impression couleur, « taille réelle » (pas « ajuster à la page »).`
- Libellés de carte : `Quand :`, `Pour qui :`, format `A4 · 1 page`.

### 4.5 Cas vides et erreurs
| Cas | Ce qu'on affiche |
|---|---|
| Recherche sans résultat | `Aucune fiche ne correspond à « {q} ». Essayez « journée », « formation » ou « audit ».` + lien `Voir toutes les fiches` |
| Fiches éteintes, carte allumée | Seule la famille « À imprimer » (carte) + « Pour moi » (guide, outils) ; pas de section vide |
| Une fiche pas encore `valideeParWill` | Absente de la liste (jamais « bientôt » ligne par ligne) |
| Tout éteint, adresse tapée à la main | Écran `Mes supports` · `Bientôt disponible. Revenez dans quelques jours.` (jamais un 404) |
| Dossier non signé / restreint / lien d'exemple | Écran « Réservé » existant de #3356 |
| Téléphone absent du dossier | Bloc contact de la fiche sans ligne téléphone (pas de trou) |
| Génération PDF en échec | La route renvoie une petite page HTML : `Le fichier n'a pas pu être préparé. Réessayez dans une minute. Si cela recommence, écrivez-nous depuis « Aide ».` (les refus de garde restent un 404 neutre) |
| Limite de débit | `Beaucoup de téléchargements en peu de temps. Réessayez dans une minute.` |
| Console (vue administrateur) | Même vue, boutons remplacés par `ActionReservee`, liens inertes |

---

## 5. Budget Web Vitals : ce qui s'applique ici

- Les routes `/apporteur/...` ne font pas partie des 15 pages stratégiques (75 KB gz) : elles suivent le cliquet **ADR 0079 : poids mesuré + 5 Ko**, `scripts/ci/plafonds-poids-apporteur.json` (mesuré le 05/12 : **132,7 Ko** par route, plafond **137,7 Ko**). Toute route nouvelle (pack, fiche PDF : routes API, pas de First Load JS ; `/supports` : page) doit y recevoir sa ligne.
- Tout reste **composant serveur, zéro JavaScript client** : pas de `next/form` (le guide `node_modules/next/dist/docs/01-app/03-api-reference/02-components/form.md` le décrit comme navigation côté client avec préchargement : du JS en plus) → `<form method="get">` natif ; filtres = liens ; replis = `<details>`.
- CLS = 0 : hauteurs fixes (en-tête 56 px, barre du bas 64 px, cartes fiche à hauteur fixe), miniatures avec `width`/`height` (guide `image.md` : ils réservent le ratio), aucune police nouvelle. `priority` est déprécié en Next 16 (`image.md`) : ne pas l'utiliser ; le LCP visé est le H1 texte, donc aucune miniature en `preload`.
- INP : aucun gestionnaire JS ; recherche = rechargement serveur (filtre d'un tableau de ~16 entrées).
- LCP ≤ 1 800 ms : la page `/supports` ne lit que le dossier (déjà lu) + le catalogue statique ; QR SVG en ligne (#3356) ; pas d'appel R2 au rendu.

### Mesure avant / après (à faire pour chaque PR, à la main : aucune gate ne mesure par route)
```
pnpm next build --experimental-build-mode compile   (stubs de build habituels)
node scripts/ci/mesure-poids-routes.mjs              → First Load JS gz par route
node scripts/ci/verifie-plafonds-apporteur.mjs       → compare aux plafonds
```
| Route | Avant (05/12) | Après | Plafond |
|---|---|---|---|
| `/apporteur/dossier/[id]/[jeton]` (accueil) | 132,7 Ko | à mesurer | 137,7 Ko |
| `/.../supports` | à mesurer sur #3356 | à mesurer | mesure + 5 Ko |
| `/.../documents` (Mon compte) | 132,7 Ko | à mesurer | 137,7 Ko |
| `/.../mes-commissions`, `/factures`, `/stats` | 132,7 Ko | à mesurer | 137,7 Ko |
Attendu : ±0 Ko (aucun composant client ajouté). LCP/CLS/INP : Lighthouse mobile local sur l'accueil et `/supports` avec le dossier d'exemple, avant et après chaque PR, noté dans la PR.

---

## 6. Découpage en PR (aucune migration ; prérequis : #3355 et #3356 fusionnées)

| Ordre | Branche | Fichiers principaux | Interrupteurs | Relecture |
|---|---|---|---|---|
| 1 | `feat/espace-1-menu-5-entrees` | `textes-espace.ts`, `EspaceCadre.tsx`, `EspaceCadre.spec.tsx`, `components/admin/apporteurs/espace/onglets-console.ts` (+spec) | « Mes supports » visible si `APPORTEUR_CARTE_VISITE_ENABLED` ou `APPORTEUR_SUPPORTS_FICHES_ENABLED` ; « Mes commissions » suit `mesCommissionsActive()` | Sonnet |
| 2 | `feat/supports-3-familles-catalogue` (= PR A/B du plan centre) | `supports/catalogue.ts` (nouveau, pur), `features/apporteurs-reseau/interrupteur-supports-fiches.ts` (nouveau, ABSENT = ÉTEINT, ajouté au registre des interrupteurs), `_vues/VueSupports.tsx`, `_vues/textes-supports.ts`, `supports/page.tsx`, specs « sans JS client » | fiches derrière `APPORTEUR_SUPPORTS_FICHES_ENABLED` + `valideeParWill` | Sonnet |
| 3 | `feat/supports-gabarit-s02-s03` | gabarit react-pdf commun, `supports/fiche/[cle]/pdf/route.ts`, S02 + S03 | idem | **Opus** (prix Journée IA, garantie) |
| 4a/4b/4c (parallèles) | `feat/supports-s05-s06`, `feat/supports-s07-s10`, `feat/supports-s08-s09-s11-s17` | entrées du catalogue + contenu PDF | idem | Sonnet ; S17 : Opus (paiement, TVA, autofacturation) |
| 5 | `feat/supports-pack-depart-miniatures` | `supports/pack/pdf/route.ts`, miniatures WebP statiques (script de génération), plafonds | idem | Sonnet |
| 6 | `feat/espace-2-accueil-que-voulez-vous-faire` | `_vues/VueAccueil.tsx`, `textes.ts` (ou `textes-accueil.ts`), specs accueil + égalité console | lit les 3 interrupteurs ci-dessus | Sonnet |
| 7 | `feat/espace-3-mon-compte` | `_vues/VueDocuments.tsx` (devient « Mon compte »), déplacement de `MonCompteBancaire` depuis l'accueil, `documents-remis.ts` | — | **Opus** (IBAN = données bancaires) |
| 8 | `feat/espace-4-commissions-sous-onglets` | `mes-commissions/page.tsx`, `factures/page.tsx`, `stats/page.tsx`, `commissions/page.tsx` (barre de sous-onglets serveur) | `mesCommissionsActive()` | Sonnet |
| 9 | `feat/supports-s04-loi-ia` | entrée S04 depuis `maquettes/S04-loi-ia.html` corrigée | idem | **Opus** (fond juridique) |
| 10 | `feat/espace-5-typo-18px` | toutes les vues de l'espace (classes de taille), specs qui figent des classes | — | Sonnet + test UI 320/360/390 px |

Ordre : 1 et 2 en parallèle (fichiers distincts), puis 3, puis 4a-c en parallèle, 5, 6 (a besoin des ancres de 2 et du pack de 5), 7, 8, 9, 10. Allumage : `APPORTEUR_SUPPORTS_FICHES_ENABLED=true` dès la PR 5 en ligne et les tests UI passés (décision de Will du 09/12), noté au registre des interrupteurs.

### Points d'attention
- Tests d'égalité HTML console/apporteur (`vues-console-accueil-entreprises.spec.tsx`, `vues-console-documents.spec.tsx`) : chaque PR qui change une vue met à jour les deux modes ensemble.
- Garde `INTERDITS_ESPACE` (test du cadre) : les nouveaux libellés doivent la passer ; y ajouter « indépendant » pour l'interface.
- `/outils` garde son adresse ; seul son point d'entrée change (Mes supports › Pour moi).
- Aucun `"/c/` en dur (QR via `urlCarte`), aucun montant de commission dans le dépôt public (S17 renvoie à « Mes commissions »).

## 7. Questions ouvertes (reco entre parenthèses)
1. Nommer Vistaprint dans le guide de commande (oui, « par exemple », sans lien d'affiliation ni prix).
2. Contenu du pack de départ : S02 + S03 + S10 + S11 (oui ; S11 en dernière page, marquée « Pour vous seul »).
3. Le challenge sort du menu et vit à l'accueil + « À imprimer » (oui).
