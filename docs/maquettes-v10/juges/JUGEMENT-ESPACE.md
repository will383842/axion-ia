# Jugement : maquette de l'espace apporteur (v4.0)

Jury indépendant, lecture seule. Fichier jugé : `docs/maquettes-v10/espace/espace.html`, branche
`dc/v10-maquette-espace` (`a9a437f05`). Références : inventaire `dc/v10-audit-inventaire` (`b2e71c6c1`,
`docs/audits/inventaire-v10/`), audit du parcours `verdict/audit-parcours-apporteur-2026-12-11` (`4c8bf9628`),
charte `docs/charte/CHARTE-AXION-IA-COM.md`, `src/server/content-gen/brand/guide-conviction.ts` (état de `main`,
`bd41aa96a`). La maquette n'a pas été modifiée.

## Méthode

- Texte visible extrait écran par écran (balises `section.ecran`, sans `script`, `style`, `svg`), puis lu en entier
  pour les écrans neufs ou refaits (E-23, E-17, E-08, E-24, E-05, E-05b, E-02, E-10, E-14, E-15) et parcouru pour les autres.
- Contrôles par script (Python, `re`) sur le texte visible et sur les feuilles de style. Pas de rendu navigateur :
  contrastes calculés sur les couleurs déclarées, pas mesurés à l'écran.
- Six juges, une note de 0 à 10 par écran. Une note de 9 suppose aucun défaut bloquant pour ce juge sur cet écran.

## Contrôles obligatoires (script)

| Contrôle                                                                                             | Résultat                                       | Détail                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « Ma page » non suivi de « web »                                                                     | **0**                                          | conforme                                                                                                                                                                                                                                                                                                                                     |
| « indépendant »                                                                                      | **0**                                          | conforme                                                                                                                                                                                                                                                                                                                                     |
| « Grenoble »                                                                                         | **0**                                          | conforme                                                                                                                                                                                                                                                                                                                                     |
| « YouTube »                                                                                          | **0**                                          | conforme                                                                                                                                                                                                                                                                                                                                     |
| « 250 salari »                                                                                       | **0**                                          | conforme                                                                                                                                                                                                                                                                                                                                     |
| « ! » dans le texte visible                                                                          | **0**                                          | conforme                                                                                                                                                                                                                                                                                                                                     |
| Autres mots interdits (« depuis 2023 », « Aucun gain garanti », « bravo », « reprise », « prorata ») | **0**                                          | conforme                                                                                                                                                                                                                                                                                                                                     |
| « Axion-IA » sans « .com »                                                                           | **0**                                          | conforme                                                                                                                                                                                                                                                                                                                                     |
| Police **sous 18 px**                                                                                | **~140 déclarations CSS + 23 styles en ligne** | 99 à 16 px, 31 à 14 px, 7 à 17 px, 2 à 15 px (et 11 px pour l'annotation de maquette, hors design). Exemples de contenu réel : `.petit`, `.pastille`, `.etiq`, `.nav-item`, `.barre-bas .bb` (14 px) ; `.erreur`, `.fiche p`, `.ent .corps dl`, `.dates-m`, `.compteur`, `.leg`, `.sous-r`, `.suivi`, `.btn-mini` (16 px). **Non conforme.** |

Le `SPEC-CHANGEMENTS.md` de la maquette annonce « Textes à 18 px au moins, sauf libellés du rail et de la barre du
bas ». Le script le dément : un message d'erreur (`.erreur`), les pastilles d'état, les dates et le corps des fiches
sont sous 18 px. La base validée (`validees/espace.html`) avait déjà 144 règles sous 18 px ; la v4.0 en a 146.

Autres relevés : compteurs « N sur M » (27 occurrences : « Parcours terminé 9 sur 9 », « 0 étape sur 9 »,
« Pour moi 4/9 » au menu) et « encore N jours » (47 occurrences, Accueil et Mes entreprises), deux formules listées
comme pression par la charte (§ 2) et par `challenge-textes-interdits.ts`. Aucun lien d'évitement (« Aller au
contenu »). Cibles de 24, 28, 32 et 40 px de haut déclarées (`min-height`) sous les 44 px demandés.

## Notes

| Écran | Nom                  | 1 Débutant 390 px | 2 Aguerri 1280 px | 3 Rédaction | 4 Accessibilité | 5 Complétude | 6 Charte | Moyenne | Verdict    |
| ----- | -------------------- | ----------------- | ----------------- | ----------- | --------------- | ------------ | -------- | ------- | ---------- |
| E-01  | Cadre et menu        | 7                 | 8                 | 7           | 5               | 7            | 7        | **6,8** | à corriger |
| E-02  | Accueil              | 5                 | 7                 | 5           | 6               | 8            | 6        | **6,2** | à corriger |
| E-03  | Mon activité         | 6                 | 8                 | 6           | 6               | 8            | 7        | **6,8** | à corriger |
| E-23  | La Journée IA        | 8                 | 8                 | 8           | 6               | 7            | 7        | **7,3** | à corriger |
| E-04  | Mes entreprises      | 6                 | 8                 | 7           | 6               | 8            | 6        | **6,8** | à corriger |
| E-04b | Demandes de rappel   | 8                 | 8                 | 8           | 6               | 8            | 8        | **7,7** | à corriger |
| E-04c | Trouver              | 7                 | 8                 | 8           | 6               | 8            | 8        | **7,5** | à corriger |
| E-04d | Ma liste             | 7                 | 8                 | 8           | 6               | 8            | 8        | **7,5** | à corriger |
| E-04e | Mes échanges         | 8                 | 8                 | 8           | 6               | 8            | 8        | **7,7** | à corriger |
| E-24  | Rendez-vous          | 7                 | 6                 | 8           | 6               | 6            | 8        | **6,8** | à corriger |
| E-05  | Mes commissions      | 6                 | 8                 | 6           | 6               | 8            | 7        | **6,8** | à corriger |
| E-05b | Factures et relevés  | 8                 | 8                 | 7           | 6               | 7            | 8        | **7,3** | à corriger |
| E-05c | Grille               | 7                 | 8                 | 7           | 6               | 8            | 8        | **7,3** | à corriger |
| E-16  | Prime du mois        | 4                 | 6                 | 4           | 6               | 8            | 6        | **5,7** | à corriger |
| E-21  | Règlement            | 6                 | 7                 | 6           | 6               | 7            | 7        | **6,5** | à corriger |
| E-22  | Présenter un contact | 6                 | 7                 | 6           | 6               | 8            | 5        | **6,3** | à corriger |
| E-06  | Aide                 | 8                 | 8                 | 8           | 6               | 8            | 8        | **7,7** | à corriger |
| E-07  | États d'accès        | 8                 | 8                 | 8           | 6               | 8            | 8        | **7,7** | à corriger |
| E-08  | Mes supports         | 8                 | 9                 | 7           | 6               | 7            | 8        | **7,5** | à corriger |
| E-09  | Fiches               | 7                 | 8                 | 8           | 6               | 8            | 8        | **7,5** | à corriger |
| E-10  | Carte de visite      | 7                 | 8                 | 6           | 6               | 8            | 8        | **7,2** | à corriger |
| E-18  | Pour moi             | 6                 | 7                 | 7           | 6               | 8            | 6        | **6,7** | à corriger |
| E-19  | Bien démarrer        | 6                 | 7                 | 6           | 6               | 7            | 6        | **6,3** | à corriger |
| E-14  | Mes réseaux          | 8                 | 8                 | 8           | 6               | 7            | 8        | **7,5** | à corriger |
| E-11  | Publications         | 8                 | 8                 | 8           | 6               | 8            | 8        | **7,7** | à corriger |
| E-12  | Médias locaux        | 8                 | 8                 | 8           | 6               | 8            | 8        | **7,7** | à corriger |
| E-13  | Avis                 | 8                 | 8                 | 8           | 6               | 8            | 8        | **7,7** | à corriger |
| E-17  | Ma page web          | 9                 | 8                 | 9           | 6               | 5            | 8        | **7,5** | à corriger |
| E-15  | Mon compte           | 7                 | 8                 | 7           | 6               | 5            | 8        | **6,8** | à corriger |
| E-20  | Ma photo             | 8                 | 8                 | 8           | 6               | 8            | 8        | **7,7** | à corriger |
|       | **Moyenne par juge** | **7,1**           | **7,7**           | **7,2**     | **6,0**         | **7,5**      | **7,4**  | **7,1** |            |

**Moyenne générale : 7,1 / 10. Aucun écran n'atteint 9.**

## Ce que chaque juge a vu

**1. Débutant sur téléphone (7,1).** La barre du bas (Accueil, Journée IA, Entreprises, Commissions, Plus) est claire,
et Ma page web est le meilleur écran : un bouton « Commencer » visible sans défiler, 4 étapes, 4 états. Il se perd
sur l'Accueil du premier jour : deux parcours empilés (« Pour démarrer, 3 étapes » puis « 0 sur 9 Bien démarrer »,
avec « Ma photo » dans les deux), puis tout le bloc des primes. La Prime du mois fait ~3 000 mots uniques : il ne
sait pas quoi faire en 5 secondes. Rendez-vous ne propose aucune action.

**2. Apporteur aguerri sur ordinateur (7,7).** Déclarer une entreprise en un clic depuis le panneau, Trouver, Ma liste
et les onglets de Mes entreprises sont efficaces. Mes supports (téléchargement direct, « Tout télécharger ») est
le meilleur écran (9). Freins : Rendez-vous sans lien vers l'entreprise ni action ; « Pourquoi ce montant ? » répété
sur chaque ligne de Mes commissions ; Prime du mois trop longue à parcourir.

**3. Rédaction (7,2).** Aucun point d'exclamation, aucun mot interdit, « Axion-IA.com » partout. Mais :

- formule codée en tête de Mes commissions et de l'Accueil : « Décembre 2026 : 2 = 150 €, 6 = 700 €, 10 = 2 000 € » ;
- contradiction sur l'Accueil : la tuile dit « 6 Journées : 600 € », le relevé du même mois dit « 6 : 700 € » ;
- jargon non expliqué : « prix net d'au moins 1 341 € HT », « chiffre d'affaires encaissé », « autofacture »,
  « Empreinte 7be2a1 » (Règlement), « SIREN », « fond perdu » (Supports) et « bords perdus » (Carte) pour la même chose,
  « 1080 × 1080 » sous chaque visuel ;
- Carte : « Ouvrez le site d'impression indiqué dans le guide » : quel guide ? ;
- Mon compte : « Votre page publique : prénom, ville si vous le souhaitez, secteurs » ne correspond pas aux étapes
  de Ma page web (photo, prénom, quelques lignes) et dit « page publique » au lieu de « Ma page web ».

**4. Accessibilité (6,0).** `lang="fr"`, `aria-current` (101), `:focus-visible`, `prefers-reduced-motion`
présents ; couples de couleurs de texte de la charte (brique `#b23f16` sur ivoire : 5,47:1). Non conforme : tailles
sous 18 px partout (y compris menu et barre du bas à 14 px, présents sur chaque écran), cibles sous 44 px, pas de lien
d'évitement. Note plafonnée à 6 sur tous les écrans, 5 pour le cadre.

**5. Complétude et parité (7,5).** Fonctions existantes (inventaire, audit) **sans écran** dans la maquette :

1. Changement de compte bancaire : formulaire après « Demander un changement » et page de confirmation
   `/apporteur/dossier/compte/[demande]/[signature]` (e-mail `apporteur-compte-a-confirmer`).
2. Lecture de l'avenant (`/avenant`, `/avenant-page`, `ContratLisible`) : Mon compte n'a que « Accepter » / « Décliner ».
3. Page `/apporteur/dossier/demande-contrat/[fiche]/[signature]`.
4. Ma page web : états envoyés par la console sans état côté espace : « Modification demandée » (`apporteur-page-precisions`),
   « Photo à refaire » (`apporteur-photo-a-refaire`), « Refusée » (`apporteur-page-refusee`).
5. Régime de TVA de l'apporteur (`apporteur-regime-tva`, `ChangerRegimeTva` côté console) : aucun affichage.
6. Liste des règlements de challenge (`/challenge/reglements`) : seul le règlement du mois (E-21) est dessiné.
7. « Mes outils en ligne » (`/outils`) : la maquette le fait disparaître sans dire ce que devient la route
   (redirection vers Mes supports ?) ni où vont les « textes à publier ».
8. Google Business : retiré de la maquette, mais le code a `equipe.kit_google_fiche_officielle` et la console
   v10 le montre encore dans Bien démarrer ; la décision de Will n'est citée nulle part.
   Écrans bien couverts : Ma page web (aperçu, corriger, retirer), Mes supports (carte en tête, miniatures : corrige les
   P1 de l'audit), Mes réseaux (images avant les étapes), Demandes de rappel, Accès, Factures et relevés.

**6. Charte et conviction (7,4).** Offre Journée IA conforme à la consigne : « Au moins 10 000 € HT de gains identifiés
par an, sinon la journée est remboursée », « Le Bras droit IA offert 1 an », « Premier contact : un échange » sans
durée, 1 490 € HT « une fois, TVA en sus », tous publics (entreprises, associations, collectivités, organisations).
Carte et visuels en « Collaborateur / Collaboratrice Axion-IA.com » (corrige le P0 de l'audit sur « indépendant »).
Écarts :

- Journée IA : la **condition** de la garantie n'apparaît pas (aujourd'hui : « le décideur et les personnes prévues
  sont présents pendant l'audit », `CONDITION_GARANTIE`), alors que la charte exige « la garantie écrite et ses conditions » ;
- « Le Bras droit IA » n'est expliqué nulle part : l'apporteur ne peut pas le présenter ;
- message à copier signé « collaboratrice Axion-IA.com » en minuscule, alors que la carte dit « Collaboratrice Axion-IA.com » ;
- Présenter un contact : « Axion-IA.com, qui aide les petites entreprises » ferme le public (charte § 2 : toutes les organisations) ;
- compteurs « N sur M » et « encore N jours » (formules de pression, § 2) ;
- ⚠️ hors maquette : `src/content/journee-ia-commun.ts` (`GARANTIE_PHRASE`, « 3 fois le prix HT ») et
  `guide-conviction.ts` (point 9 : « Diagnostic IA gratuit, 45 minutes ») portent encore l'ancienne offre. La maquette
  ne pourra pas passer en code tant que la source unique n'est pas changée.

## Verdict

**< 9 : à corriger.** Moyenne générale 7,1. Les points bloquants sont les tailles de texte (contrôle obligatoire en
échec), les états manquants de Ma page web, le changement de compte bancaire et la lecture de l'avenant sans écran,
et la Prime du mois trop longue. Liste précise : `CORRECTIONS.md`, partie A.
