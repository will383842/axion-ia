# Troisième jury : maquette de l'espace apporteur (v4.1)

Jury indépendant, lecture seule. Fichier jugé : `docs/maquettes-v10/espace/espace.html`, branche
`dc/v10-maquette-espace` (`c8cdf363b`). Références : jury 2 `dc/v10-juges-2` (`a4a0cb673`), inventaire
`dc/v10-audit-inventaire` (`b2e71c6c1`), charte `docs/charte/CHARTE-AXION-IA-COM.md` et
`src/server/content-gen/brand/guide-conviction.ts` de `main` (`bd41aa96a`). Les `CONTROLES.md`, `RESUME.md` et
`SPEC-CHANGEMENTS.md` des auteurs n'ont **pas** servi de preuve : chaque contrôle a été refait.

## Méthode

1. **Rendu réel dans Chrome 158 sans interface (Playwright)** : les 31 écrans × tous leurs états = **218 états**,
   chacun à **360, 390 et 1280 px** (654 rendus), plus un passage complet à **640 px** (zoom 200 % sur un écran de
   1280). Pour chaque rendu : taille calculée de chaque nœud de texte visible (texte SVG multiplié par son échelle
   d'écran), débordement horizontal (élément qui sort du cadre et n'est pas dans une zone défilante), défilement
   horizontal du document, chevauchement des libellés de navigation, cibles cliquables sous 44 px.
2. **Mots visibles** comptés sur le `innerText` de l'écran actif (les volets repliés ne comptent pas).
3. **Contrôles par script** sur le texte visible de chaque état (mots interdits) et sur le texte complet du fichier.
4. **Captures lues** : Accueil (360, 1280, états rempli, premier jour, liste compacte), Mes entreprises (360),
   Ma page web (390), Ma carte de visite (1280, état neutre), La Journée IA (1280).
5. Notes de 0 à 10 par écran et par critère (10 critères de la consigne). 9 = aucun défaut qui gêne ce critère.

## Contrôles obligatoires (refaits)

| Contrôle                                                   | Résultat                                   | Détail                                                                                                                                                                                   |
| ---------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « Ma page » sans « web »                                   | **1**                                      | E-17, état « Une modification est demandée » : bouton **« Corriger ma page »**. Le contrôle des auteurs (`/Ma page(?! web)/g`) est sensible à la casse et ne voit pas « ma page ».       |
| « indépendant », « Grenoble », « YouTube », « 250 salari » | **0**                                      | sur les 654 rendus                                                                                                                                                                       |
| « reprise », « prorata »                                   | **0**                                      | (mot entier ; « entreprise » exclu)                                                                                                                                                      |
| « Google Business » visible                                | **0**                                      |                                                                                                                                                                                          |
| « Axion-IA » sans « .com »                                 | **0**                                      | (le logo image porte « Axion-IA .com »)                                                                                                                                                  |
| « ! » visible                                              | **0**                                      |                                                                                                                                                                                          |
| Police sous 18 px, rendu, SVG compris                      | **0 nœud** à 360, 390, 640 et 1280 px      | corrigé depuis le jury 2 (SVG de E-03 à 17,4 px)                                                                                                                                         |
| Débordement horizontal à 360 px                            | **0 défilement**, mais **2 textes coupés** | E-02 « Aguerri, liste compacte » : « Réservée jusqu'au 29 décembre 2026 » coupée à 382 px par un `overflow:hidden` ; E-18 Pour moi : pastille `.bn` coupée (383 px à 360, 406 px à 390). |
| Chevauchement de la barre du bas (360 px)                  | **0**                                      | « Accueil · Journée · Entreprises · Argent · Plus » sur une ligne ; 5 px seulement entre deux libellés                                                                                   |
| Chevauchement de textes dans un écran                      | **1 réel, tous écrans larges**             | E-02 « Mon activité en bref » : « entreprises » touche « rendez- » (« entreprisesrendez-vous ») à 360 **et** à 1280 px ; « 1 000 € HT » coupé entre « 1 » et « 000 ».                    |
| Cibles sous 44 px                                          | **0 visible**                              |                                                                                                                                                                                          |

## Défaut nouveau, trouvé au rendu : la barre du bas s'affiche sur ordinateur

À **1024, 1280, 1366, 1440 et 1920 px**, la barre du bas du téléphone (« Accueil · Journée · Entreprises ·
Argent · Plus ») s'affiche **en plus** du panneau latéral, fixée en bas de l'écran, par-dessus le contenu.
Cause mesurée (CDP, règles appliquées à `.barre-bas`) : la règle `@container app (min-width:768px){.barre-bas{display:none}}`
est suivie de deux règles `.barre-bas{display:flex}` et `.barre-bas{display:grid}` hors requête, qui l'annulent.
La maquette validée (`validees/espace.html`) n'avait **pas** ce défaut à 1280 px : c'est une **régression** de la
v4.1. Elle touche **chaque écran** à l'ordinateur : double navigation, contenu masqué en bas de page.

## Vérification des corrections du jury 2

| N°   | Demandé                                           | Constat du jury 3                                                                                                                                                                                                                                                                                                                  |
| ---- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A-1  | Barre du bas lisible à 360 px                     | **Faite** (libellés courts, aucun chevauchement). **Effet de bord** : barre visible sur ordinateur (régression ci-dessus).                                                                                                                                                                                                         |
| A-2  | Date qui déborde                                  | **Partielle** : retour à la ligne sur l'état rempli ; l'état « liste compacte » coupe encore la date à 360 px.                                                                                                                                                                                                                     |
| A-3  | Une seule date par carte, « Protégée »            | **Faite** (capture 360 px).                                                                                                                                                                                                                                                                                                        |
| A-4  | « Texte de Will à fournir »                       | **Partielle** : la ligne est retirée, mais « Le Bras droit IA · Offert 1 an » reste **sans un mot d'explication** ; et un autre texte de travail est apparu : « (formule à valider par Will) » sur E-10 Carte, visible par l'apporteur.                                                                                            |
| A-5  | « Voir l'entreprise » sur chaque rendez-vous      | **Faite** (4 lignes sur 4).                                                                                                                                                                                                                                                                                                        |
| A-6  | Accords masculins pour Camille                    | **Faite** (« prêt », « trouvé », « déconnecté », « payé » : 0 pour Camille ; « Que l'on vous trouve », « Tous vos liens seront coupés »). **Mais** E-17 Ma page web, état d'arrivée (persona Hugo) : l'aperçu montre **« Camille Roux · Collaborateur Axion-IA.com »** sous l'avatar « H ».                                        |
| A-7  | État neutre (carte, signature, page web, visuels) | **Partielle** : un seul écran (E-10, « Présentée comme : Neutre ») ; rien sur E-14 signature, E-17 page web, E-08 visuels. Le libellé « **Présentée** comme » est lui-même accordé au féminin.                                                                                                                                     |
| A-8  | Accord lu dans `presenteeComme`                   | **Faite** (« Utilisé partout : carte, page web, visuels »).                                                                                                                                                                                                                                                                        |
| A-9  | « Ma TVA » une seule fois                         | **Faite**.                                                                                                                                                                                                                                                                                                                         |
| A-10 | Adresse technique dans Mon compte                 | **Faite** (0 « /apporteur/ » visible).                                                                                                                                                                                                                                                                                             |
| A-11 | « Avenant 2.8 », « Texte d'exemple »              | **Faite**. E-25 annonce un « Avenant **2.9** » que la console ne connaît pas.                                                                                                                                                                                                                                                      |
| A-12 | Condition de la garantie 10 000 € HT              | **Non faite** (attend Will) : l'écran affiche toujours la condition de l'ancienne garantie ; la charte ne contient ni « 10 000 € » ni « Bras droit IA ».                                                                                                                                                                           |
| A-13 | Prime du mois ≤ 150 mots par état                 | **Faite** (43 à 63 mots selon l'état).                                                                                                                                                                                                                                                                                             |
| A-14 | Accueil ≈ 250 mots                                | **Faite** (127 à 181 mots).                                                                                                                                                                                                                                                                                                        |
| A-15 | `/avenant-page`                                   | **Faite** : nouvel écran E-25 (lecture, 3 points, accepter, décliner, 5 états). Mais ses 2 boutons sont marqués `a-creer` alors que l'inventaire dit que la page **existe** (#3215, E9a).                                                                                                                                          |
| A-16 | Liste des règlements                              | **Faite** (état « Règlements précédents (liste) »).                                                                                                                                                                                                                                                                                |
| A-17 | Retirer ma page web                               | **Faite** (confirmation, puis « Page retirée »).                                                                                                                                                                                                                                                                                   |
| A-18 | Liaisons de Ma page web                           | **Faite** (80 % `existe`). Bien démarrer reste à 15 % (309 `propose`), Ma photo à 26 %, Ma liste à 7 %.                                                                                                                                                                                                                            |
| A-19 | SVG ≥ 18 px                                       | **Faite** (mesuré, 0 nœud).                                                                                                                                                                                                                                                                                                        |
| A-20 | Avatar « H » devant Camille                       | **Non faite** (voir A-6).                                                                                                                                                                                                                                                                                                          |
| A-21 | Phrase des 120 jours                              | **Faite** (0 « Vos 120 jours partent »).                                                                                                                                                                                                                                                                                           |
| A-22 | « Pourquoi ce montant ? » une fois                | **Faite** (1 en tête, « Détail du montant » par ligne).                                                                                                                                                                                                                                                                            |
| A-23 | Pied « v4.1 »                                     | **Faite**.                                                                                                                                                                                                                                                                                                                         |
| A-24 | Points-virgules                                   | **Faite** (0 « ; » dans le texte visible).                                                                                                                                                                                                                                                                                         |
| C-1  | Contrôle au rendu                                 | **Partielle** : le pied affiche « Contrôle automatique : 0 écart » alors que le rendu montre la barre du bas sur ordinateur, le chevauchement de « Mon activité en bref » et « Corriger ma page ».                                                                                                                                 |
| C-2  | Jeu de données unique                             | **Non fait.** Écarts restants : attestation de vigilance « **En vérification** » (espace) contre « **À fournir · Pas encore déposée** » (console) — l'écart s'est inversé depuis le jury 2 ; demande de modification de la page : « préciser le secteur… » (espace) contre « retirer le nom de la ville dans le titre » (console). |
| C-3  | Charte d'abord                                    | **Non fait** (décision de Will attendue).                                                                                                                                                                                                                                                                                          |

## Exigences propres à ce jury

- **Ordre « Bien démarrer » demandé** : 1) Ma page web, 2) carte de visite (Vistaprint), 3) page Facebook pro (puis
  Instagram, LinkedIn, TikTok), 4) supports (affiches, bannières, photos de profil), 5) première entreprise, visible
  dès l'Accueil. **Non conforme** :
  - Accueil du premier jour : « Pour démarrer, 3 étapes : Ma photo, Ma page web, Ma première entreprise ». Ni carte,
    ni Facebook, ni supports.
  - Bien démarrer (E-19) : Ma photo, Ma page web, Ma carte de visite, Mes premières fiches imprimées, **LinkedIn,
    Facebook**, signature, Instagram, TikTok, puis « Déclarer ma première entreprise » hors parcours. Facebook est
    6ᵉ au lieu de 3ᵉ ; aucune étape « supports (affiches, bannières, photos de profil) ».
- **Vistaprint : 0 mention** dans tout le fichier. « Faire imprimer mes cartes » ouvre une bulle « un imprimeur, en
  ligne ou près de chez vous ».
- **Affiche** : le code a l'affiche Journée IA de l'apporteur (`equipe.apporteur_affiche_journee_ia`,
  `src/features/apporteurs-reseau/supports/__tests__/affiche-journee-ia.spec.tsx`) ; **Mes supports n'en a pas**.
  La seule affiche téléchargeable est celle du challenge, dans Prime du mois → « Les règles ».

## Notes par écran et par critère

Téléphone = rendu à 360 et 390 px. Qualité visuelle = rendu réel à 390 et 1280 px ; elle est plafonnée à 7 sur
chaque écran par la barre du bas affichée sur ordinateur.

| Écran | Nom                          | Intuitivité | Modernité | Facilité | Compréhension | Cohérence | Complétude | Téléphone 360/390 | Accords | Charte et conviction | Qualité visuelle | Moyenne | Verdict    |
| ----- | ---------------------------- | ----------- | --------- | -------- | ------------- | --------- | ---------- | ----------------- | ------- | -------------------- | ---------------- | ------- | ---------- |
| E-01  | Cadre et menu                | 8           | 7         | 7        | 8             | 7         | 9          | 8                 | 9       | 9                    | 6                | **7,8** | à corriger |
| E-02  | Accueil                      | 7           | 8         | 8        | 7             | 7         | 6          | 6                 | 9       | 8                    | 6                | **7,2** | à corriger |
| E-03  | Mon activité                 | 8           | 8         | 8        | 8             | 8         | 9          | 8                 | 9       | 9                    | 7                | **8,2** | à corriger |
| E-23  | La Journée IA                | 9           | 8         | 9        | 7             | 7         | 7          | 8                 | 9       | 6                    | 7                | **7,7** | à corriger |
| E-04  | Mes entreprises              | 8           | 8         | 8        | 8             | 8         | 9          | 8                 | 9       | 9                    | 7                | **8,2** | à corriger |
| E-04b | Demandes de rappel           | 9           | 8         | 9        | 9             | 8         | 9          | 9                 | 9       | 9                    | 7                | **8,6** | à corriger |
| E-04c | Trouver                      | 8           | 8         | 8        | 8             | 8         | 9          | 9                 | 9       | 9                    | 7                | **8,3** | à corriger |
| E-04d | Ma liste                     | 8           | 8         | 8        | 8             | 8         | 9          | 9                 | 9       | 9                    | 7                | **8,3** | à corriger |
| E-04e | Mes échanges                 | 9           | 8         | 9        | 9             | 8         | 9          | 9                 | 9       | 9                    | 7                | **8,6** | à corriger |
| E-24  | Rendez-vous                  | 9           | 8         | 9        | 9             | 8         | 9          | 9                 | 9       | 9                    | 7                | **8,6** | à corriger |
| E-05  | Mes commissions              | 9           | 8         | 9        | 9             | 9         | 9          | 9                 | 9       | 9                    | 7                | **8,7** | à corriger |
| E-05b | Factures et relevés          | 9           | 8         | 9        | 9             | 9         | 9          | 9                 | 9       | 9                    | 7                | **8,7** | à corriger |
| E-05c | Grille                       | 9           | 8         | 9        | 9             | 9         | 9          | 9                 | 9       | 9                    | 7                | **8,7** | à corriger |
| E-16  | Prime du mois                | 9           | 8         | 9        | 9             | 8         | 9          | 9                 | 9       | 9                    | 7                | **8,6** | à corriger |
| E-21  | Règlement                    | 8           | 8         | 9        | 8             | 9         | 9          | 9                 | 9       | 9                    | 7                | **8,5** | à corriger |
| E-22  | Présenter un contact         | 8           | 8         | 8        | 8             | 9         | 9          | 9                 | 9       | 9                    | 7                | **8,4** | à corriger |
| E-06  | Aide                         | 9           | 8         | 9        | 9             | 8         | 8          | 9                 | 9       | 9                    | 7                | **8,5** | à corriger |
| E-07  | États d'accès                | 9           | 8         | 9        | 9             | 9         | 9          | 9                 | 9       | 9                    | 7                | **8,7** | à corriger |
| E-08  | Mes supports                 | 8           | 8         | 8        | 8             | 7         | 5          | 9                 | 9       | 8                    | 7                | **7,7** | à corriger |
| E-09  | Fiches                       | 9           | 8         | 9        | 9             | 9         | 9          | 9                 | 9       | 9                    | 7                | **8,7** | à corriger |
| E-10  | Carte de visite              | 8           | 8         | 7        | 8             | 8         | 5          | 9                 | 8       | 7                    | 7                | **7,5** | à corriger |
| E-18  | Pour moi                     | 7           | 8         | 8        | 7             | 8         | 8          | 8                 | 9       | 9                    | 7                | **7,9** | à corriger |
| E-19  | Bien démarrer                | 6           | 8         | 7        | 7             | 6         | 5          | 8                 | 9       | 8                    | 7                | **7,1** | à corriger |
| E-14  | Mes réseaux                  | 8           | 8         | 8        | 9             | 8         | 8          | 9                 | 9       | 9                    | 7                | **8,3** | à corriger |
| E-11  | Publications                 | 8           | 8         | 8        | 8             | 8         | 8          | 9                 | 9       | 9                    | 7                | **8,2** | à corriger |
| E-12  | Médias locaux                | 8           | 8         | 8        | 9             | 8         | 8          | 9                 | 9       | 9                    | 7                | **8,3** | à corriger |
| E-13  | Avis                         | 9           | 8         | 9        | 9             | 8         | 9          | 9                 | 9       | 9                    | 7                | **8,6** | à corriger |
| E-17  | Ma page web                  | 9           | 8         | 9        | 9             | 6         | 9          | 9                 | 5       | 8                    | 7                | **7,9** | à corriger |
| E-15  | Mon compte                   | 9           | 8         | 9        | 9             | 6         | 9          | 9                 | 9       | 9                    | 7                | **8,4** | à corriger |
| E-20  | Ma photo                     | 9           | 8         | 9        | 9             | 8         | 9          | 9                 | 9       | 9                    | 7                | **8,6** | à corriger |
| E-25  | Avenant de la page (nouveau) | 8           | 8         | 9        | 8             | 6         | 8          | 9                 | 9       | 9                    | 7                | **8,1** | à corriger |
|       | **Moyenne par critère**      | **8,4**     | **8,0**   | **8,5**  | **8,4**       | **7,8**   | **8,3**    | **8,7**           | **8,8** | **8,7**              | **6,9**          | **8,2** |            |

**Moyenne générale : 8,2 / 10** (jury 2 : 8,1 sur ses huit juges). **Aucun écran n'a 9 sur chaque critère** ;
la qualité visuelle (6,9) et la cohérence (7,8) sont les plus basses.

## Ce qui tire chaque critère

- **Intuitivité (8,4)** : Accueil clair, « Déclarer une entreprise » en un geste, Rendez-vous corrigé. Freins :
  « Pour moi » ne dit pas qu'il contient les réseaux et les publications ; le premier jour ne donne pas l'ordre
  demandé.
- **Modernité (8,0)** : cartes, pastilles, anneaux, panneau sombre soigné. Double navigation sur ordinateur.
- **Facilité (8,5)** : 1 clic pour déclarer, 1 pour la page web. 3 à 4 clics pour Facebook ou LinkedIn au
  téléphone (Plus → Pour moi → Mes réseaux → Facebook).
- **Compréhension (8,4)** : phrases courtes, aucun point-virgule. « Le Bras droit IA · Offert 1 an » sans
  explication ; « Présentée comme » lu par un homme.
- **Cohérence (7,8)** : écarts de données avec la console (vigilance, motif de modification de page) ; avenant
  2.9 inconnu de la console ; E-25 marqué « à créer » alors qu'il existe ; nom de Camille sur l'aperçu de Hugo.
- **Complétude (8,3)** : écrans manquants du jury 2 comblés (E-25, liste des règlements, retrait de page). Manquent :
  affiche Journée IA, commande de cartes (Vistaprint), étape « supports » du parcours, état neutre hors carte.
- **Téléphone (8,7)** : 0 texte sous 18 px, 0 défilement horizontal à 360. Restent : chevauchement de « Mon activité
  en bref », date coupée en liste compacte, pastille coupée dans Pour moi, 5 px entre libellés de la barre.
- **Accords (8,8)** : grand progrès. Restent : aperçu « Camille Roux · Collaborateur » (E-17), « Présentée comme »,
  état neutre seulement sur la carte.
- **Charte et conviction (8,7)** : brique, ivoire, mocha, Manrope et Fraunces, aucune pression, « Axion-IA.com »
  partout. Restent : offre 10 000 € HT absente de la charte (seule source de vérité), condition de l'ancienne
  garantie, « formule à valider par Will » à l'écran.
- **Qualité visuelle (6,9)** : à 1280 px l'écran est beau et aéré (Journée IA, Carte), mais la barre du bas couvre
  le bas de chaque page ; dans « Mon activité en bref », les libellés des trois chiffres se touchent et « 1 000 € »
  se coupe ; avatar « H » mal centré dans l'en-tête du téléphone.

## Verdict

**À corriger.** Moyenne 8,2, aucun écran à 9 sur tous les critères. Les corrections du jury 2 sont faites pour
l'essentiel (18 sur 24 entièrement), mais la v4.1 introduit une régression visible sur chaque écran à l'ordinateur,
et l'ordre du parcours demandé (page web, carte Vistaprint, Facebook, supports, entreprise) n'est pas celui de la
maquette. Liste priorisée : `CORRECTIONS.md`, partie A.
