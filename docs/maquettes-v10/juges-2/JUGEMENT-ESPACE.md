# Second jury : maquette de l'espace apporteur (v4.1, après corrections)

Jury indépendant, lecture seule. Fichier jugé : `docs/maquettes-v10/espace/espace.html`, branche
`dc/v10-maquette-espace` (`01b91eb52`). Références : premier jury `dc/v10-juges` (`e82cafa63`), inventaire
`dc/v10-audit-inventaire` (`b2e71c6c1`), audit du parcours `verdict/audit-parcours-apporteur-2026-12-11`
(`4c8bf9628`), charte `docs/charte/CHARTE-AXION-IA-COM.md` et `guide-conviction.ts` de `main` (`bd41aa96a`).
La maquette n'a pas été modifiée. `CONTROLES.md` et `RESUME.md` des auteurs n'ont **pas** servi de preuve :
tout a été refait.

## Méthode

1. **Contrôles par script sur le HTML** (Python, `html.parser` et `re`) : texte visible hors `script`, `style`,
   `svg` et pied de contrôle ; attributs lus à part (`aria-label`, `alt`, `title`, `placeholder`) ; toutes les
   déclarations `font-size` et `font:` de la feuille et des styles en ligne.
2. **Rendu réel dans Chrome (Playwright)** : les 30 écrans × tous leurs états = **209 états**, chacun à **390 px**
   (cadre téléphone de 360 px) et à **1280 px**, soit **418 rendus**. Pour chaque rendu : taille calculée de
   chaque nœud de texte visible (y compris le texte SVG multiplié par son échelle d'écran), hauteur de chaque cible
   cliquable, nombre de mots visibles, débordement horizontal. Captures lues pour l'Accueil, Mes entreprises,
   Mes commissions.
3. **Vérification de chaque correction du premier jury** (A-1 à A-30, C-1, C-2) dans le texte rendu, pas dans le
   compte rendu des auteurs.
4. Huit juges, une note de 0 à 10 par écran. 9 = aucun défaut bloquant pour ce juge sur cet écran.

## Contrôles obligatoires

| Contrôle                                                                     | Résultat                 | Détail                                                                                                                                                                              |
| ---------------------------------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « Ma page » non suivi de « web »                                             | **0**                    | conforme (texte et attributs)                                                                                                                                                       |
| « indépendant »                                                              | **0**                    | conforme                                                                                                                                                                            |
| « Grenoble »                                                                 | **0**                    | conforme                                                                                                                                                                            |
| « YouTube »                                                                  | **0**                    | conforme                                                                                                                                                                            |
| « 250 salari »                                                               | **0**                    | conforme                                                                                                                                                                            |
| « ! » dans le texte visible                                                  | **0**                    | conforme, aussi sur les 418 rendus                                                                                                                                                  |
| « depuis 2023 », « Aucun gain garanti », « bravo », « reprise », « prorata » | **0**                    | conforme                                                                                                                                                                            |
| « Axion-IA » sans « .com »                                                   | **0**                    | conforme                                                                                                                                                                            |
| Police sous 18 px, **feuille de style**                                      | **0 / 351 déclarations** | conforme (premier jury : ~140) ; aucune taille relative `em` ou `%`                                                                                                                 |
| Police sous 18 px, **rendu réel**                                            | **5 nœuds**              | E-03 Mon activité à 390 px : textes du graphique SVG (`text.val`) rendus à **17,4 px** une fois le SVG réduit. Seul écart. Une `span.sr` à 13,3 px est invisible (lecteur d'écran). |
| Cibles sous 44 px                                                            | **0 cible visible**      | les seules hauteurs sous 44 px sont des `input.sr` masqués (cases cochées par leur étiquette) et des `label` de champ                                                               |
| Lien d'évitement                                                             | **présent**              | « Aller au contenu », premier élément                                                                                                                                               |

**Défauts que le grep ne voit pas, trouvés au rendu :**

- **Barre du bas du téléphone illisible** (capture E-02, 360 px) : passés à 18 px, les libellés « Entreprises » et
  « Commissions » **se chevauchent** (« EntreprisesCommissions ») et « Journée IA » passe sur deux lignes. Le
  risque était noté par les auteurs ; il est réalisé. Présent sur **chaque écran** au téléphone.
- **Débordement à 360 px** : la date « Réservée jusqu'au 1ᵉʳ février 2027 » (`.jl`, `white-space:nowrap`) sort de
  la carte (jusqu'à 459 px pour un cadre de 360) sur l'Accueil et Mes entreprises.
- **Mes entreprises** : la même date est écrite **deux fois** par carte (sous le nom, puis sous la barre) ; et les
  entreprises **Protégées** portent « Protégée jusqu'au 14 avril 2027 » puis « **Réservée** jusqu'au 14 avril
  2027 ».

## Vérification des corrections du premier jury

| N°          | Correction demandée                                  | Constat du second jury                                                                                                                                                                                                                       |
| ----------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A-1         | Tailles ≥ 18 px                                      | **Faite** dans la feuille (0/351). **Effet de bord** : barre du bas qui se chevauche ; SVG de E-03 à 17,4 px au téléphone.                                                                                                                   |
| A-2         | 3 états de Ma page web                               | **Faite** (modification demandée, nouvelle photo, page non retenue, chacun avec motif et bouton).                                                                                                                                            |
| A-3         | Changement de compte bancaire                        | **Faite** (formulaire, « Regardez vos e-mails », 3 cas de confirmation). Mais l'adresse technique `/apporteur/dossier/compte/[demande]/[signature]` est écrite **dans l'écran** (« Page ouverte depuis le lien de l'e-mail : … »).           |
| A-4         | Lecture de l'avenant                                 | **Faite** (3 points, texte, PDF, Accepter et Décliner en bas). Texte d'exemple non signalé comme tel à l'écran ; « Version 2 » alors que le code parle d'avenant 2.8.                                                                        |
| A-5         | Tuile de prime 700 €                                 | **Faite**.                                                                                                                                                                                                                                   |
| A-6         | Premier jour : un seul parcours                      | **Faite**.                                                                                                                                                                                                                                   |
| A-7         | Formule codée                                        | **Faite** dans les écrans (« En décembre : 150 € dès 2 Journées… »).                                                                                                                                                                         |
| A-8         | « Ce qui compte »                                    | **Faite**.                                                                                                                                                                                                                                   |
| A-9         | Prime du mois courte                                 | **Partielle**. État « rempli » : 118 mots visibles (conforme). Autres états : 228 à **615** mots (temps fort 615, complet 552).                                                                                                              |
| A-10        | Condition de la garantie                             | **Faite à l'écran**, mais c'est la condition de **l'ancienne** garantie : non validée par Will pour la nouvelle.                                                                                                                             |
| A-11        | Bras droit IA expliqué                               | **Non faite** : la ligne visible dit « **Texte de Will à fournir** : ce que c'est, en mots de dirigeant. » Un texte de travail est affiché à l'apporteur.                                                                                    |
| A-12        | Source unique de l'offre                             | **Faite dans la SPEC** (§ 9). Constat : `main` porte toujours « 3 fois le prix » et « 45 minutes », et la **charte** ne contient ni « 10 000 € » ni « Bras droit IA » : l'offre de la maquette n'existe encore dans aucune source de vérité. |
| A-13        | Rendez-vous : « Voir l'entreprise » sur chaque ligne | **Non faite, contrairement au RESUME des auteurs** (« Voir l'entreprise sur chaque ligne ») : le lien n'existe que sur la ligne **annulée** ; « Prévu » et « Tenu » n'ont aucune action.                                                     |
| A-14        | Régime de TVA                                        | **Faite**, mais la carte « Ma TVA » est affichée **deux fois** dans l'état rempli de Mon compte (en tête, puis après Ma photo).                                                                                                              |
| A-15        | « Ma page web » partout                              | **Faite**.                                                                                                                                                                                                                                   |
| A-16        | Pas de compteur « N sur M »                          | **Faite** dans l'espace.                                                                                                                                                                                                                     |
| A-17        | Dates au lieu de compte à rebours                    | **Faite**, avec le débordement et le doublon décrits plus haut.                                                                                                                                                                              |
| A-18        | Message de Présenter un contact                      | **Faite**.                                                                                                                                                                                                                                   |
| A-19        | Lien d'évitement, 44 px                              | **Faite** (mesuré).                                                                                                                                                                                                                          |
| A-20        | Règlements précédents, version                       | **Partielle** : « Version 1 du 18 décembre 2026, texte figé » fait ; « Règlements précédents » n'ouvre qu'une infobulle de maquette : la liste (`/challenge/reglements`) n'a toujours pas d'écran.                                           |
| A-21 à A-27 | Finitions                                            | **Faites** (vérifiées : note du cadre, dimensions, marge de coupe, Collaboratrice, autofacture expliquée, « Nos couleurs et notre logo »). A-26 SIREN : retiré.                                                                              |
| A-28 à A-30 | Google, `/outils`, `/demande-contrat`                | **Faites dans la SPEC** ; `/outils` et Google restent « à confirmer par Will ».                                                                                                                                                              |
| C-1         | Contrôle en pied                                     | **Fait**. Il ne mesure que la feuille de style : il ne voit ni le chevauchement de la barre du bas, ni le texte SVG réduit. Le pied affiche encore « Maquette **v4.0** ».                                                                    |
| C-2         | Jeu de données unique                                | **Non fait.** Écarts restants avec la console : voir JUGEMENT-CONSOLE, juge 5.                                                                                                                                                               |

## Notes

Les colonnes 1 à 6 sont les six juges de la consigne ; 7 et 8 les deux juges ajoutés.

| Écran | Nom                  | 1 Débutant 390 | 2 Aguerri 1280 | 3 Rédaction | 4 Accessibilité | 5 Complétude | 6 Charte | 7 Homme/Femme | 8 Modernité et front/back | Moyenne | Verdict    |
| ----- | -------------------- | -------------- | -------------- | ----------- | --------------- | ------------ | -------- | ------------- | ------------------------- | ------- | ---------- |
| E-01  | Cadre et menu        | 6              | 8              | 8           | 6               | 8            | 8        | 8             | 8                         | **7,5** | à corriger |
| E-02  | Accueil              | 6              | 7              | 7           | 6               | 8            | 8        | 7             | 8                         | **7,1** | à corriger |
| E-03  | Mon activité         | 7              | 8              | 8           | 7               | 8            | 8        | 8             | 7                         | **7,6** | à corriger |
| E-23  | La Journée IA        | 8              | 8              | 6           | 8               | 7            | 6        | 8             | 7                         | **7,2** | à corriger |
| E-04  | Mes entreprises      | 6              | 8              | 7           | 6               | 8            | 8        | 8             | 8                         | **7,4** | à corriger |
| E-04b | Demandes de rappel   | 8              | 8              | 9           | 8               | 8            | 9        | 9             | 8                         | **8,4** | à corriger |
| E-04c | Trouver              | 8              | 8              | 9           | 8               | 8            | 9        | 9             | 7                         | **8,2** | à corriger |
| E-04d | Ma liste             | 8              | 8              | 9           | 8               | 8            | 9        | 9             | 7                         | **8,2** | à corriger |
| E-04e | Mes échanges         | 8              | 8              | 9           | 8               | 8            | 9        | 9             | 7                         | **8,2** | à corriger |
| E-24  | Rendez-vous          | 7              | 6              | 9           | 8               | 7            | 9        | 9             | 7                         | **7,8** | à corriger |
| E-05  | Mes commissions      | 8              | 8              | 8           | 8               | 9            | 9        | 9             | 9                         | **8,5** | à corriger |
| E-05b | Factures et relevés  | 8              | 9              | 9           | 8               | 9            | 9        | 9             | 9                         | **8,8** | à corriger |
| E-05c | Grille               | 8              | 9              | 9           | 8               | 9            | 9        | 9             | 9                         | **8,8** | à corriger |
| E-16  | Prime du mois        | 7              | 8              | 7           | 8               | 9            | 8        | 9             | 8                         | **8,0** | à corriger |
| E-21  | Règlement            | 7              | 8              | 8           | 8               | 7            | 8        | 9             | 8                         | **7,9** | à corriger |
| E-22  | Présenter un contact | 7              | 8              | 8           | 8               | 8            | 9        | 9             | 8                         | **8,1** | à corriger |
| E-06  | Aide                 | 8              | 8              | 9           | 8               | 8            | 9        | 9             | 7                         | **8,2** | à corriger |
| E-07  | États d'accès        | 8              | 9              | 9           | 8               | 9            | 9        | 9             | 9                         | **8,8** | à corriger |
| E-08  | Mes supports         | 8              | 9              | 9           | 8               | 8            | 9        | 9             | 8                         | **8,5** | à corriger |
| E-09  | Fiches               | 8              | 9              | 9           | 8               | 9            | 9        | 9             | 8                         | **8,6** | à corriger |
| E-10  | Carte de visite      | 8              | 9              | 9           | 8               | 9            | 9        | 6             | 9                         | **8,4** | à corriger |
| E-18  | Pour moi             | 8              | 8              | 9           | 8               | 9            | 9        | 9             | 8                         | **8,5** | à corriger |
| E-19  | Bien démarrer        | 7              | 8              | 8           | 8               | 8            | 8        | 6             | 7                         | **7,5** | à corriger |
| E-14  | Mes réseaux          | 8              | 8              | 9           | 8               | 8            | 9        | 8             | 7                         | **8,1** | à corriger |
| E-11  | Publications         | 8              | 8              | 9           | 8               | 9            | 9        | 9             | 7                         | **8,4** | à corriger |
| E-12  | Médias locaux        | 8              | 8              | 9           | 8               | 9            | 9        | 9             | 7                         | **8,4** | à corriger |
| E-13  | Avis                 | 8              | 8              | 9           | 8               | 9            | 9        | 9             | 8                         | **8,5** | à corriger |
| E-17  | Ma page web          | 8              | 8              | 9           | 8               | 9            | 9        | 8             | 6                         | **8,1** | à corriger |
| E-15  | Mon compte           | 7              | 8              | 7           | 8               | 8            | 8        | 7             | 8                         | **7,6** | à corriger |
| E-20  | Ma photo             | 8              | 8              | 9           | 8               | 9            | 9        | 9             | 7                         | **8,4** | à corriger |
|       | **Moyenne par juge** | **7,6**        | **8,1**        | **8,4**     | **7,8**         | **8,3**      | **8,6**  | **8,5**       | **7,7**                   | **8,1** |            |

**Moyenne générale (8 juges) : 8,1 / 10. Moyenne sur les 6 juges du premier jury : 8,1 (contre 7,1).
Aucun écran n'atteint 9 de moyenne.** Les meilleurs (Factures et relevés, Grille, États d'accès) sont à 8,8 ; Mes commissions à 8,5.

## Ce que chaque juge a vu

**1. Débutant sur téléphone, 390 px (7,6).** Il sait quoi faire en 5 secondes sur l'Accueil du premier jour
(« Pour démarrer, 3 étapes ») et sur Ma page web (« Commencer »). Mais la barre du bas, son seul repère, est
cassée : deux libellés se chevauchent sur chaque écran. Sur Mes entreprises, la date sort de la carte et se répète.
L'Accueil rempli fait 524 mots visibles ; la Prime du mois, hors état rempli, 228 à 615. Rendez-vous : il ne peut
ouvrir que le rendez-vous annulé.

**2. Apporteur aguerri, 1280 px (8,1).** Panneau latéral, onglets de Mes entreprises, « Déclarer une entreprise »
en un clic, Factures et Grille : efficaces et propres. Freins : Rendez-vous sans action sur les rendez-vous prévus
et tenus ; « Pourquoi ce montant ? » répété sur chaque ligne de Mes commissions (8 fois) ; Mon compte répète la
carte TVA.

**3. Rédaction (8,4).** Aucun point d'exclamation, aucun mot interdit, « Axion-IA.com » partout, formule codée
supprimée. Restent : « Texte de Will à fournir » visible sur La Journée IA ; une adresse technique entre crochets
dans Mon compte ; « Montants HT. … Montants hors taxes (HT). » à la suite sur l'Accueil ; « Vos 120 jours partent
de cette date » (de quoi ?) dans Premiers pas ; 19 points-virgules dans des phrases qui gagneraient à être coupées.

**4. Accessibilité et lisibilité (7,8).** Grand progrès mesuré : 0 déclaration sous 18 px, lien d'évitement,
aucune cible visible sous 44 px, aucun « ! ». Plafonné à 8 au téléphone par la barre du bas qui se chevauche
(texte illisible, zones tactiles confondues) et, sur E-03, par le texte des graphiques à 17,4 px. Mes entreprises
et l'Accueil à 6 : texte qui déborde de sa carte à 360 px.

**5. Complétude et parité (8,3).** Comblé depuis le premier jury : 3 états de Ma page web, changement de compte
bancaire, lecture de l'avenant, régime de TVA. **Restent sans écran** (inventaire `ECRANS-ESPACE`) :

1. `/avenant-page` (« Avenant — Demandes reçues par votre page », E9a, `ContratLisible` + actions) : aucun écran,
   aucune mention.
2. `/challenge/reglements` (liste des règlements passés) : une infobulle de maquette, pas un écran.
3. `/demande-contrat/[fiche]/[signature]` : déclarée hors périmètre (accepté, raison écrite).
4. Ma page web : l'état « Retirer ma page web ? » (confirmation, `retirerMaPageAction`) n'est pas dessiné ; seul le
   bouton l'est.
5. Écarts de données avec la console pour la même Camille (attestation de vigilance « À fournir » ici, « déposée le
   08/12, à vérifier » dans la console ; 7 ventes ici, 8 dans la console ; texte de la page web différent).

**6. Charte et conviction (8,6).** Offre conforme à la consigne : « Au moins 10 000 € HT de gains identifiés par
an, sinon la journée est remboursée », « Le Bras droit IA · Offert 1 an », « Premier contact : un échange » sans
durée, 1 490 € HT, tous publics. « Collaborateur / Collaboratrice Axion-IA.com » sur les supports, aucune tirelire,
aucune pression. Écarts : Bras droit IA toujours inexpliqué ; condition de garantie de l'ancienne offre ; la charte,
« seule source de vérité », ne porte pas encore la nouvelle offre (changement à faire d'abord dans la charte,
§ 17, sur décision de Will).

**7. Homme / Femme (8,5).** Bien : les supports de Camille disent « Collaboratrice Axion-IA.com », ceux de Hugo
« Collaborateur » ; le message à copier propose les deux. Défauts :

- **Accords au masculin pour Camille** : « Quand vous êtes **prêt** » (Bien démarrer, état « tout fait », persona
  Camille ; 14 occurrences dans les états), « **Être trouvé** près de chez vous » (Page Facebook pro), « Vous serez
  **déconnecté** de tous vos liens » (Mon compte, confirmation), « vous êtes **payé** au plus tard » (Prime du mois).
- **Aucun état neutre** : le code connaît `presenteeComme: "neutre"` (`src/lib/equipe/photo-adresse.ts:21`,
  `affiche-journee-ia-donnees.ts:26`) ; la maquette ne montre jamais la carte, la signature, la page web ni les
  visuels d'une personne qui n'a pas dit comment elle est présentée.
- **Carte de visite** : « Accord de la mention : Collaboratrice / Collaborateur » est un choix posé **sur la
  carte**. Il doit lire et écrire `presenteeComme` (une seule réponse pour carte, page, affiches, visuels), sinon
  la carte et la page web peuvent se contredire.
- Aperçu de Ma page web : l'avatar porte « **H** » devant « Camille Roux » (initiale de Hugo) ; à vérifier.

**8. Modernité et harmonie front/back (7,7).** L'écran est moderne et soigné à 1280 px (capture de Mes
commissions : hiérarchie nette, pastilles d'état, aucune surcharge). Chaque bouton porte `data-liaison` ; mesure
par écran de la part « existe » (le reste est « propose », « a-creer » ou « conditionnel ») : Ma page web **0 %**,
Ma photo 6 %, Ma liste 7 %, Trouver 11 %, Publications 14 %, Bien démarrer 15 % (309 boutons « propose »), Mes
réseaux 15 %, La Journée IA 16 %. Or l'inventaire dit que Ma page web **existe** dans le code (v2 éteinte :
`/ma-page/apercu`, `/ma-page/corriger`, `/ma-page/retirer`, `validerApercuAction`, `retirerMaPageAction`) : les
liaisons de cet écran sont **fausses**, ce qui trompera l'intégration. À l'inverse, des fonctions du backend sans
écran : `/avenant-page`, liste des règlements, confirmation de retrait de page.

## Verdict

**< 9 : à corriger.** Moyenne générale 8,1 (premier jury : 7,1). Les corrections de fond ont été faites, mais
cinq points empêchent la validation : barre du bas illisible au téléphone, débordement et doublon des dates,
texte de travail « Texte de Will à fournir » à l'écran, accords au masculin pour une apporteuse et aucun état
neutre, Rendez-vous sans action (correction annoncée faite, non faite). Liste : `CORRECTIONS.md`, partie A.
