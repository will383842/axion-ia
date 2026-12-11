# Second jury : maquette de la console des apporteurs (après corrections)

Jury indépendant, lecture seule. Fichier jugé : `docs/maquettes-v10/console/console.html`, branche
`dc/v10-maquette-console` (`4bd115fc0`). Références : premier jury `dc/v10-juges` (`e82cafa63`), inventaire
`dc/v10-audit-inventaire` (`b2e71c6c1` : `ECRANS-CONSOLE`, `EMAILS`, `ECARTS-V10`), audit du parcours
(`4c8bf9628`), charte de `main` (`bd41aa96a`). La maquette n'a pas été modifiée ; `CONTROLES.md` et `RESUME.md` des
auteurs n'ont pas servi de preuve.

## Méthode

Identique au jugement de l'espace : contrôles par script sur le HTML, puis **rendu Chrome des 25 écrans × tous
leurs états (94 états) à 390 px et à 1280 px, soit 188 rendus** : taille calculée de chaque texte visible (SVG
compris), hauteur des cibles, mots visibles, débordement. Captures lues : Commissions et fiche apporteur au cadre
« Fenêtre » (1280 px). Le juge 1 est une personne de l'équipe qui ouvre la console pour la première fois, au
téléphone.

## Contrôles obligatoires

| Contrôle                                                                     | Résultat                                       | Détail                                                                                                |
| ---------------------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| « Ma page » non suivi de « web »                                             | **0**                                          | conforme (premier jury : 1)                                                                           |
| « indépendant », « Grenoble », « YouTube », « 250 salari »                   | **0**                                          | conforme                                                                                              |
| « ! » visible                                                                | **0**                                          | conforme, aussi sur les 188 rendus                                                                    |
| « reprise », « prorata », « bravo », « depuis 2023 », « Aucun gain garanti » | **0**                                          | conforme (premier jury : 5 « reprise »)                                                               |
| « Axion-IA » sans « .com », « Google Business »                              | **0**                                          | conforme                                                                                              |
| Police sous 15 px, **feuille de style**                                      | **0 / 183**                                    | conforme ; `.stat .vl small` est en `max(15px, .5em)` : jamais sous 15 px                             |
| Police sous 15 px, **rendu réel**                                            | **190 nœuds, tous sur C-02 Pilotage à 390 px** | textes des graphiques SVG rendus à **14,5-14,6 px** une fois réduits au téléphone. Aucun autre écart. |
| Cibles sous 44 px                                                            | **0 cible visible**                            | seuls des `input.sr` masqués                                                                          |
| Lien d'évitement                                                             | **présent**                                    | « Aller au contenu »                                                                                  |

**Défaut trouvé au rendu :** au cadre « Fenêtre » (1280 px, rail déplié), le tableau de **Commissions** est coupé à
droite : la colonne d'action (« Qualifier… ») et le filtre « Commandes à attribuer » sortent de l'écran. Le document
s'élargit de 1280 à 1440 px sur **tous** les écrans en mode « Ordinateur » (cadre fixe de 1440 px : acceptable pour
une maquette, mais le cadre de 1280 px doit tenir sans couper une action).

## Vérification des corrections du premier jury

| N°          | Correction demandée                       | Constat du second jury                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-1         | « reprise »                               | **Faite** (0). Reste « Attente vigilance » en titre de tuile (demandé : « attente de vigilance »).                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| B-2         | « Ma page sur le site »                   | **Faite**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| B-3         | Bien démarrer = 9 étapes de l'espace      | **Faite** (même ordre, signature en 7).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| B-4         | Tailles ≥ 15 px                           | **Faite** dans la feuille ; graphiques SVG du Pilotage à 14,5 px au téléphone.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| B-5         | Filtres des modèles                       | **Faite** (« Entreprises présentées (à l'apporteur) »).                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| B-6         | Supports identiques                       | **Faite** : 9 fiches, mêmes noms et même ordre que E-09 ; 1640 × 624, 1640 × 924, 1080 × 1440. Mais la `SPEC-CHANGEMENTS.md` dit encore « cinq fiches ».                                                                                                                                                                                                                                                                                                                                                                            |
| B-7         | « Prendre un échange »                    | **Faite**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| B-8         | Commandes à attribuer                     | **Faite** (onglet, « Aucun apporteur », aperçu). Coupé à 1280 px.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| B-9         | Relevés : préparer, envoyer               | **Faite**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| B-10        | Montant viré selon le régime              | **Faite**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| B-11        | Régime de TVA                             | **Faite**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| B-12        | Actions manquantes de la fiche            | **Faite** (affecter de force, rectificatif, e-mails envoyés, messages reçus, rendez-vous réservés, relier la fiche équipe).                                                                                                                                                                                                                                                                                                                                                                                                         |
| B-13        | Données de Camille                        | **Partielle.** Faits : autofactures `AF-2026-0001/0004-0007`, entreprises, plus d'`A-2026-0311`. **Restent** : attestation de vigilance « déposée le 08/12, à vérifier » (console) contre « À fournir » et « Une attestation est à déposer » (espace, état rempli) ; « Ventes 8 (6 trouvées par elle) » contre 7 lignes dans Mes commissions de l'espace ; texte de page web différent (« Je présente Axion-IA.com aux dirigeants… » contre « J'aide les dirigeants de Lyon… ») ; « Pièce d'identité Acceptée » contre « Validée ». |
| B-14        | Fiche plus courte                         | **Faite** (bloc « À faire pour Camille », 8 onglets ; 47 mots visibles médians par état).                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| B-15, B-16  | Pages web à valider                       | **Faites**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| B-17        | Fonctions des Entreprises présentées      | **Faite**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| B-18        | Modèles d'e-mails                         | **Partielle** : 43 modèles sur 61 gabarits, sans code visible.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| B-19        | Écrans « Existant » et « Lot 3 » dessinés | **Non faite** (raison donnée : pas de captures). Ces 10 écrans restent un titre et une adresse ; « Contrôle du registre » absent.                                                                                                                                                                                                                                                                                                                                                                                                   |
| B-20, B-21  | Jargon du cadre et de `regles.ts`         | **Faites** (0 « IDOR », 0 « Opus », 0 « regles.ts »).                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| B-22        | Accessibilité                             | **Faite** (mesuré).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| B-23 à B-25 | Villes, libellés, « visios »              | **Faites** (0 « Née le », 0 « visios », Julien Garnier : Bordeaux partout, Sophie Lambert : Nantes).                                                                                                                                                                                                                                                                                                                                                                                                                                |
| B-26        | Densité Pilotage et Challenges            | **Partielle** : ligne « À faire maintenant » ajoutée ; Pilotage toujours **~1 590 mots visibles** par état, Challenges jusqu'à 541.                                                                                                                                                                                                                                                                                                                                                                                                 |
| C-1, C-2    | Contrôle en pied, données uniques         | C-1 fait (feuille seulement) ; C-2 non fait.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## Notes

Les colonnes 1 à 6 sont les six juges de la consigne ; 7 et 8 les deux juges ajoutés.

| Écran       | Nom                       | 1 Débutant 390 | 2 Aguerri 1280 | 3 Rédaction | 4 Accessibilité | 5 Complétude | 6 Charte | 7 Homme/Femme | 8 Modernité et front/back | Moyenne | Verdict    |
| ----------- | ------------------------- | -------------- | -------------- | ----------- | --------------- | ------------ | -------- | ------------- | ------------------------- | ------- | ---------- |
| C-01        | Cadre de la console       | 7              | 7              | 8           | 8               | 8            | 9        | 9             | 8                         | **8,0** | à corriger |
| C-02        | Pilotage                  | 5              | 7              | 7           | 7               | 8            | 9        | 9             | 8                         | **7,5** | à corriger |
| C-03        | Retours                   | 8              | 8              | 8           | 8               | 8            | 9        | 9             | 6                         | **8,0** | à corriger |
| C-04        | Apporteurs (liste)        | 8              | 8              | 8           | 8               | 8            | 9        | 7             | 9                         | **8,1** | à corriger |
| C-04        | Fiche apporteur           | 7              | 8              | 8           | 8               | 8            | 8        | 6             | 8                         | **7,6** | à corriger |
| C-05        | Entreprises présentées    | 8              | 8              | 8           | 8               | 9            | 9        | 9             | 8                         | **8,4** | à corriger |
| C-06        | Commissions               | 8              | 7              | 8           | 7               | 9            | 9        | 9             | 8                         | **8,1** | à corriger |
| C-06        | Relevés                   | 8              | 8              | 9           | 8               | 9            | 9        | 9             | 9                         | **8,6** | à corriger |
| C-06        | Relevés de novembre 2026  | 8              | 8              | 9           | 8               | 9            | 9        | 9             | 8                         | **8,5** | à corriger |
| C-06        | Comptes bancaires         | 8              | 8              | 9           | 8               | 8            | 9        | 9             | 9                         | **8,5** | à corriger |
| C-07        | Challenges et primes      | 6              | 7              | 7           | 8               | 8            | 8        | 9             | 7                         | **7,5** | à corriger |
| C-07        | Modèles d'e-mails         | 8              | 8              | 8           | 8               | 7            | 9        | 9             | 7                         | **8,0** | à corriger |
| C-08        | Photos récentes           | 8              | 8              | 9           | 8               | 8            | 9        | 9             | 6                         | **8,1** | à corriger |
| C-09        | Pages web à valider       | 8              | 8              | 9           | 8               | 9            | 9        | 9             | 8                         | **8,5** | à corriger |
| Recrutement | Candidats                 | 8              | 8              | 9           | 8               | 8            | 9        | 9             | 9                         | **8,5** | à corriger |
| Existant    | Provenance des annonces   | 5              | 6              | 8           | 8               | 5            | 8        | 8             | 5                         | **6,6** | à corriger |
| Existant    | Liens de campagne         | 5              | 6              | 8           | 8               | 5            | 8        | 8             | 5                         | **6,6** | à corriger |
| Existant    | Trame d'échange           | 5              | 6              | 8           | 8               | 5            | 8        | 8             | 5                         | **6,6** | à corriger |
| Existant    | Tunnel vidéo              | 5              | 6              | 8           | 8               | 5            | 8        | 8             | 5                         | **6,6** | à corriger |
| Existant    | Cartes QR                 | 5              | 6              | 8           | 8               | 5            | 8        | 8             | 5                         | **6,6** | à corriger |
| Existant    | Documents du contrat      | 5              | 6              | 8           | 8               | 5            | 8        | 8             | 5                         | **6,6** | à corriger |
| Existant    | Registre                  | 5              | 6              | 8           | 8               | 4            | 8        | 8             | 5                         | **6,5** | à corriger |
| Existant    | Journal des autofactures  | 5              | 6              | 8           | 8               | 5            | 8        | 8             | 5                         | **6,6** | à corriger |
| Existant    | Paiements sortants (DAS2) | 5              | 6              | 8           | 8               | 5            | 8        | 8             | 5                         | **6,6** | à corriger |
| Lot 3       | Emplacements Lot 3        | 5              | 5              | 8           | 8               | 4            | 8        | 8             | 4                         | **6,2** | à corriger |
|             | **Moyenne par juge**      | **6,5**        | **7,0**        | **8,2**     | **7,9**         | **6,9**      | **8,5**  | **8,4**       | **6,7**                   | **7,5** |            |

**Moyenne générale (8 juges) : 7,5 / 10. Moyenne sur les 6 juges du premier jury : 7,5 (contre 6,5). Aucun écran
n'atteint 9 de moyenne.** Les meilleurs (Relevés, Comptes bancaires, Candidats, Relevés de novembre, Pages web à
valider) sont à 8,5-8,6. Les dix écrans « Existant » et « Lot 3 » tirent la moyenne vers le bas (6,2 à 6,6) : ils
ne sont pas dessinés.

## Ce que chaque juge a vu

**1. Nouvelle personne de l'équipe, au téléphone (6,5).** La fiche apporteur s'ouvre sur « À faire pour Camille » :
on sait quoi faire. Le Pilotage, lui, montre ~1 590 mots visibles à l'arrivée et ses graphiques sont à 14,5 px.
Les dix écrans non dessinés n'apprennent rien.

**2. Administrateur aguerri, 1280 px (7,0).** « Virement fait » à 4 gardes, préparation et envoi des relevés,
commandes à attribuer, validation des pages après aperçu : le travail d'argent se fait sans chercher. Mais le
tableau de Commissions coupe sa colonne d'action à 1280 px avec le rail déplié ; les écrans « Existant » ne
permettent aucun geste.

**3. Rédaction (8,2).** Plus aucun mot interdit ni jargon technique dans les écrans neufs. Restent : « Attente
vigilance » ; « Résilier le contrat : … la maquette ne les redessine pas » (note de maquette dans l'écran) ;
les phrases longues du Pilotage et des Challenges.

**4. Accessibilité (7,9).** Mesuré : 0 déclaration sous 15 px, lien d'évitement, 0 cible visible sous 44 px.
Écarts : texte SVG du Pilotage à 14,5 px au téléphone ; colonne coupée à 1280 px.

**5. Complétude et parité (6,9).** Fonctions **sans écran** (inventaire `ECRANS-CONSOLE`, composants
`COMP/fiche/*`) :

1. Les 9 écrans « Existant » et le Lot 3 (non dessinés) ; « Contrôle du registre » (`CON/registre`).
2. `EtatKbis` (état du Kbis), `RenvoiNotificationResiliation`, `LienArchive`, `RetraitDuReseau` : absents de
   l'onglet « Fin de contrat », qui se limite à « Résilier le contrat… » et à la neutralisation RGPD.
3. Invitation groupée (`equipe.invitation_groupee`, page `/`) : absente.
4. Changements de compte : les pages `nouvelle`, `[demandeId]`, `[demandeId]/rib` ne sont pas détaillées.
5. Modèles d'e-mails : 18 gabarits `apporteur-*` sur 61 non listés.
6. Parité avec l'espace pour Camille : voir B-13 ci-dessus (vigilance, nombre de ventes, texte de la page).

**6. Charte et conviction (8,5).** Brique seule couleur d'action, aucune tirelire, « Axion-IA.com » partout,
« Prendre un échange », pas de formule de pression dans les relevés. `SPEC-CHANGEMENTS.md` **périmée** (« cinq
fiches », filtre « Aux entreprises présentées », « hors maquette : affectation de force, régime de TVA ») : elle
contredit l'écran, et c'est elle que lira l'intégration.

**7. Homme / Femme (8,4).** Les écrans qui parlent à Camille l'accordent bien (« Contresignée », « Ce qu'elle doit
changer », « Collaboratrice Axion-IA.com », « Accord de la mention choisi par Camille »). Défauts :

- liste des apporteurs et fiche : « Camille Roux **Actif** » (au lieu d'« Active ») ;
- légende du Pilotage : « signé = signé **par lui** » (mettre « par la personne ») ;
- `presenteeComme` n'est **affiché nulle part** : l'équipe ne voit pas comment la personne est présentée (elle /
  lui / neutre), alors que c'est ce champ qui choisit les couleurs et la mention de ses supports ; aucun exemple
  d'apporteur en accord neutre.

**8. Modernité et harmonie front/back (6,7).** Rendu moderne et calme (capture de Commissions : rail mocha, tuiles,
pastilles, tableau aéré). Part des boutons dont l'action **existe** (`data-liaison`) : Retours **2 %** (66 « a-creer »),
Pilotage 18 %, Photos récentes 22 %, Challenges 30 %, Modèles d'e-mails 36 %. Ces écrans promettent beaucoup de
gestes que le serveur n'a pas ; la maquette ne dit pas lesquels sont prévus dans quel lot. À l'inverse, des fonctions
qui existent côté serveur n'ont pas d'écran (liste du juge 5).

## Verdict

**< 9 : à corriger.** Moyenne générale 7,5 (premier jury : 6,5). Les P0 du premier jury sont faits. Ce qui bloque
encore : dix écrans non dessinés, parité de données incomplète avec l'espace, Pilotage trop long, colonne coupée à
1280 px, accords et `presenteeComme` absents, SPEC périmée. Liste : `CORRECTIONS.md`, partie B.
