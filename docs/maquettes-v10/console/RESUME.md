# Résumé : maquette console, branche dc/v10-maquette-console

1. Fiche apporteur : 3 onglets ajoutés. Documents (recherche, filtres, classement par type), Supports (lecture seule, fiches, carte recto verso, bannières, photos de profil sur 4 réseaux), Page web (aperçu Ordinateur et Mobile, dernier regard, Valider et publier, Demander une modification).
2. Commissions : « Marquer versé » devient « Virement fait » avec 4 gardes (gel, compte, 4 derniers caractères de l'IBAN, montant) ; nouvel état « Virements gelés » ; jamais de tirelire.
3. Pastille « Payé via la console / via Telegram » dans Versées et dans les relevés.
4. Relevés : « Ouvrir » mène à un nouvel écran de détail du mois avec « Virement fait ».
5. Nouvel écran « Pages web à valider » (filtres, états vides utiles), relié par « Autres pages » et un bouton de la liste des apporteurs.
6. Modèles d'e-mails : recherche, filtre apporteurs / entreprises, aperçu Ordinateur et Mobile, historique avec retour en arrière.
7. Challenges : carte « Affiche du challenge » (A4, PDF). Photos récentes et retrait de photo : inchangés.
8. Partout : textes en 15 px minimum (styles à 14 px relevés), vérifié à 390 et 1280 px.
9. Identiques : navigation à 7 entrées, Pilotage, Retours, Apporteurs, Entreprises, Candidats, Annonces, Tunnel, Cartes QR, Documents du contrat, Registre, DAS2, espace et journée IA (non touchés).
10. Fichiers : console.html, SPEC-CHANGEMENTS.md, RESUME.md ; pnpm-lock.yaml non touché, aucune PR.

## Corrections du jury (section B de CORRECTIONS.md + section C)

Contrôles relancés : voir `CONTROLES.md` (tous à 0). Chaque ligne : **appliquée** ou **non appliquée** (avec la raison).

### P0

1. « Reprise » (Commissions, Comptes bancaires) : **appliquée**. « Autres : attente de vigilance, annulées, récupérées, retenues », état « Récupérée », bouton « Récupérer une commission », « Mettre à jour les empreintes ». Les « Reprise telle quelle » des écrans existants deviennent « Écran existant, conservé tel quel ».
2. « Ma page sur le site » : **appliquée** (« Ma page web »).
3. Bien démarrer : **appliquée**. « Fiche Google Business Profile » retirée, « Ma signature d'e-mail » en étape 7 ; mêmes 9 étapes, même ordre que E-19 (anneau et compteur recalés : 4 sur 9, comme l'espace).
4. Tailles : **appliquée**. Toutes les déclarations sous 15 px passent à 15 px (rail, barre du haut, erreurs, annotations, `.stat .vl small`).
5. C-07 filtres : **appliquée**. « Dossier et contrat », « Entreprises présentées (à l'apporteur) », « Argent », « Page web », « Challenges » ; les cinq modèles de présentation partent à l'apporteur.
6. Supports : **appliquée**. Neuf fiches (carte en tête), Facebook 1640 × 624 et 1640 × 924, Instagram 1080 × 1440.
7. Aperçu de la page : **appliquée** (« Prendre un échange »).
8. Commandes à attribuer : **appliquée**. Nouvel onglet dans Commissions (choisir l'apporteur ou « Aucun apporteur », aperçu du message).
9. Relevés de novembre : **appliquée**. « Préparer les relevés », « Envoyer à tous », aperçu du message, bandeau d'anomalie, état « Envoyés le … ».
10. Tiroir « Virement fait » : **appliquée**. « Montant viré (TTC si l'apporteur facture la TVA) », comparé au montant dû selon le régime, régime affiché.

### P1

11. Régime de TVA : **appliquée** (ligne « TVA : non assujetti » et « Changer le régime » avec aperçu, onglet Contrat).
12. Actions manquantes : **appliquée**. « Affecter de force » et « Émettre un rectificatif » (Activité, partie Argent), e-mails envoyés, messages reçus et rendez-vous réservés (Échanges), « Relier sa fiche équipe » (Page web). Les rendez-vous Calendly sont dessinés comme « Rendez-vous réservés » : leur source exacte reste à confirmer.
13. Données de Camille : **appliquée en grande partie**. Ventes, entreprises, dates, autofactures `AF-2026-0001/0004/0005/0006/0007`, relevés (4), pièces (identité validée, justificatif d'activité reçu, vigilance à vérifier partout) alignés sur l'espace. **Non appliqué** : le jeu de données unique partagé par les deux fichiers (section C, point 2) : les deux maquettes restent deux fichiers HTML autonomes, alignés à la main.
14. Longueur de la fiche : **appliquée**. Bloc « À faire pour Camille » (pièce, page, prime) avec boutons ; Connexions regroupé dans Contrat, Réseau dans Activité : 8 onglets.
15. C-09 : **appliquée** (« Ouvrir » partout ; « Valider et publier » seulement dans la fiche, après l'aperçu).
16. C-09 actions : **appliquée** (« Demander une nouvelle photo » et « Refuser la page », motif et aperçu du message).
17. C-05 : **appliquée** (« Rattraper une déclaration », onglet « Rendez-vous proposés » avec Valider/Refuser, « Étendre à l'entreprise »).
18. C-07 couverture : **appliquée en partie**. 43 modèles listés, groupés, sans code technique visible (infobulle). Les 11 premiers sont modifiables, les 32 autres « Texte fixe » avec aperçu ; la règle (jamais d'adresse web ni de montant dans un modèle modifiable) est écrite sous le tableau. **Non appliqué** : les 61 gabarits au complet ; les e-mails aux candidats sont renvoyés à l'écran Candidats.
19. Écrans « Existant » (9) et « Lot 3 » : **non appliquée**. Les dessiner fidèlement demande des captures de la console réelle ; les inventer à la main serait faux. À faire avec les captures. Seul le texte « Reprise telle quelle » a été corrigé.
20. C-01 rédaction : **appliquée** (« Axion-IA.com » ; la mention de test d'accès et de relecture est retirée de l'écran).
21. « regles.ts » : **appliquée** (« Calculé automatiquement selon le contrat. Cet écran montre ce qui a été retenu à l'époque. »).
22. Accessibilité : **appliquée**. Lien « Aller au contenu » ; commandes à 44 px au moins (rail, barre du haut, commutateurs, sélecteur de la barre de maquette).

### P2

23. Villes : **appliquée** (Julien Garnier : Bordeaux, Sophie Lambert : Nantes, partout).
24. Libellés : **appliquée** (« Créée le », « À verser »).
25. « visios tenues » : **appliquée** (« rendez-vous tenus »).
26. Densité de C-02 et C-07 : **appliquée en partie**. Ligne « À faire maintenant » en tête des deux écrans. **Non appliqué** : le repli des tuiles secondaires (demande un arbitrage sur ce qui est secondaire).

### Section C

1. Contrôles par script en pied : **appliquée** (bloc « Contrôle automatique de la maquette » en bas de la page) ; résultats dans `CONTROLES.md`.
2. Jeu de données unique lu par les deux maquettes : **non appliquée** (voir point 13) : demande un fichier d'exemple commun et un changement de la façon dont les deux pages sont construites.

### Reste à décider

- Les deux nouveaux e-mails d'aperçu (« Commande non attribuée », « Relevé mensuel ») reprennent les noms de modèles de l'inventaire ; aucun texte n'est écrit.
- `pnpm-lock.yaml` : non touché, aucune installation lancée.

## Second jury (CORRECTIONS.md, jury 2) : section B, section C et exigence du fondateur

Contrôles relancés : voir `CONTROLES.md` (tout à 0, passe au rendu comprise).

### Section B · P0

1. Écrans « Existant » et « Lot 3 » : **appliquée en partie**. Les 9 écrans « Existant » sont redessinés en schémas d'après le code (tableaux d'exemple, état vide, DAS2 en carte d'export ; le Registre devient « Contrôle du registre »). **Non appliquée** : les captures de la console réelle, impossibles sans accès à la console ; chaque schéma le dit à l'écran. Le « Lot 3 » reste en emplacements : ce sont des décisions en attente de Will, il n'y a rien à dessiner.
2. C-06 Commissions à 1280 px : **appliquée** (Produit fusionné avec Entreprise, boutons courts, filtres à la ligne ; aucun `.tw` ne dépasse, tous onglets, mesuré).
3. Parité de Camille : **appliquée en grande partie**. Vigilance « À fournir » partout, identité « Validée », 7 ventes dont 6 trouvées par elle, texte de page « J'aide les dirigeants de Lyon… ». **Non appliquée** : un fichier de données unique lu par les deux maquettes (voir section C).

### Section B · P1

4. Genre (« Active » / « signé par la personne ») : **appliquée**.
5. `presenteeComme` dans la fiche et la liste, apporteur d'exemple au neutre (Julien Garnier) : **appliquée**.
6. C-02 Pilotage : **appliquée en partie**. « À faire maintenant » et « Les chiffres clés » ouverts, huit blocs repliés. Le nombre de mots (300) n'est pas mesuré : les graphiques et tableaux repliés comptent encore dans la page.
7. Graphiques au téléphone à 15 px minimum : **appliquée** (mesuré à 390 px).
8. Fin de contrat (Kbis, retrait du réseau, notification, archive) : **appliquée**, note de maquette retirée.
9. Invitation groupée (`equipe.invitation_groupee`, éteinte par défaut) : **appliquée**.
10. Comptes bancaires : détail d'une demande, RIB (quatre derniers caractères), nouvelle demande au nom de l'apporteur : **appliquée**.
11. Modèles d'e-mails : **non appliquée**. Les 18 gabarits restants ne sont pas reproduits ; une note à l'écran dit pourquoi ils sont exclus. La liste exacte est à relever dans le code.
12. `SPEC-CHANGEMENTS.md` remise d'accord avec l'écran : **appliquée**.
13. Liaisons front/back : **non appliquée**. Le lot prévu de chaque bouton « a-creer » n'est écrit nulle part dans le dépôt de la maquette ; en inventer un serait faux. À faire avec le planning des lots. Les nouvelles commandes (`B-CON-864` à `B-CON-970`) sont toutes « a-creer », sauf l'export DAS2.

### Section B · P2

14. Tuile « En attente de l'attestation de vigilance » : **appliquée**.
15. Challenges et primes plus courts : **non appliquée** (repli des tuiles secondaires à arbitrer). L'onglet ajouté « Valider un challenge » est lui-même court.

### Section C

1. Passe navigateur au contrôle : **appliquée** (tailles calculées SVG compris, débordement des tableaux, aux deux largeurs). Elle tourne hors du dépôt ; le résultat est dans `CONTROLES.md`. Le chevauchement des libellés de la barre du bas concerne l'espace, pas la console.
2. Jeu de données unique : **non appliquée** (deux fichiers HTML autonomes, alignés à la main sur les faits de Camille).
3. Charte d'abord (offre 10 000 € HT) : **non appliquée**, décision de Will puis charte, hors de cette maquette.
4. Règle de genre écrite : **appliquée** pour la console (section 7 de `SPEC-CHANGEMENTS.md`, exemples elle / lui / neutre dans la liste des apporteurs).

### Exigence du fondateur : Challenges vérifiables avant validation

**Appliquée** : onglet « Valider un challenge » (C-07) : « Voir comme l'apporteur » (carte et escalier, Ordinateur et Mobile), aperçu de l'e-mail d'annonce tel que reçu, aperçu de la page publique, récapitulatif (période, conditions, paliers, récompenses, budget prévu, apporteurs concernés), contrôles de conformité (textes interdits, aucun décompte, aucun classement), états Brouillon / À valider / Publié / Terminé / Primes à valider, puis « Valider et publier ». Le budget et le nombre d'apporteurs sont des chiffres d'exemple.

### Divers

- Aucun changement de `pnpm-lock.yaml`, de `src/`, de `.github/` ni de `package.json`. Branche non rebasée.

## Troisième jury : section B de CORRECTIONS.md + section C

Contrôles relancés : voir `CONTROLES.md` (tous à 0). Chaque ligne : **appliquée** ou **non appliquée** (avec la raison). Les lignes « A-n » de l'espace ne sont pas dans cette maquette ; celles qui touchent la console sont reprises ici.

### P0

- **B-1 / A-8 · attestation de vigilance : appliquée côté console.** « En vérification » (fiche, onglet Dossier, « À faire pour Camille »), comme l'espace ; données dans `docs/maquettes-v10/donnees-communes.json`. Reste à faire dans la maquette de l'espace : la lire dans ce même fichier (autre branche).
- **B-2 · neuf écrans « Existant » : non appliquée.** Il faut des captures de la console réelle (états vide, erreur, sans droit) ou l'accord écrit de Will pour les juger hors maquette ; aucun des deux n'est disponible dans cet environnement (pas d'accès à la console en ligne). Écrans inchangés.
- **P0 (1) barre du bas sur ordinateur : sans objet ici** (console : pas de barre du bas ; mesuré, aucun élément du téléphone affiché à 1280 px).
- **P0 (4) textes provisoires : appliquée** (aucune formule « à valider », garantie ni Bras droit IA dans la console ; contrôle ajouté).
- **P0 (5) un seul jeu de données : appliquée côté console** (fichier commun créé ; vigilance, motif de modification, avenant 2.8).
- **P0 (7) polices ≥ 15 px : appliquée** (0 sous 15 px, mesuré au rendu à 360, 390 et 1280 px ; texte, rail, barre, erreurs).
- **P0 (7) Interdits : appliquée** (écran C-10, liste entreprises et personnes, motif, date, par qui ; ajout, retrait, états). Périmètre du mot à confirmer par Will.
- **P0 (7) contrôles avant validation : appliquée** (cinq lignes cochées, bouton fermé si une ligne est rouge).
- **P0 (7) Pilotage et Challenges raccourcis : appliquée** (226 et 89 mots à l'arrivée).
- **P0 (2), (3), (6) Bien démarrer, supports, « Mon activité en bref » : sans objet console** (maquette de l'espace).

### P1

- **B-3 · Pilotage 300 mots : appliquée** (226 mots ; « À faire maintenant » et quatre compteurs ouverts, le reste replié).
- **B-4 · Challenges 250 mots, 12 onglets : appliquée** (89 mots ; arrivée « À faire maintenant » ; calendrier, import, produits, règlements, interrupteurs, annonce, modèles sous « Réglages » ; paliers et temps forts rangés dans « Réglages »).
- **B-5 · contrôles avant « Valider » : appliquée** (dates sans chevauchement, budget calculé, produits éligibles, règlement rédigé, annonce future ; exemple « une ligne rouge »).
- **B-6 · Interdits : appliquée** (voir ci-dessus).
- **B-7 · liaisons par lot : appliquée sous réserve.** Chaque `a-creer` (343) porte `data-lot` C-L1 à C-L9 ; découpage proposé, à valider par Will. Rien n'a été retiré de la maquette : aucun élément n'est resté sans lot.
- **B-8 · 18 gabarits : appliquée, chiffre corrigé.** Recalculés contre `catalogue.ts` : **20** gabarits exclus, listés un par un avec leur raison (12 candidats, 3 équipe, 5 compte bancaire) ; quatre autres noms sont déjà listés sous un autre nom d'écran.
- **B-9 · fiche à 360 px : appliquée** (document de 360 px, mesuré ; aucun débordement).
- **B-10 · cibles du rail : appliquée** (44 px ; liens du Studio, Rendez-vous, Agenda, À traiter, Prospection et lien de marque).
- **C-1 jeu de données unique : appliquée côté console.**
- **C-2 charte d'abord (offre, Vistaprint, mention neutre) : non appliquée.** Décision de Will, charte § 17, hors périmètre.
- **C-3 contrôle au rendu : appliquée** (tailles calculées et commandes sous 44 px dans le pied de la page ; « Ma page » insensible à la casse).

### P2

- **B-11 · fiche « À faire pour Camille » : appliquée** (colonne d'action de 200 px, boutons alignés à droite).
- **B-12 · pastilles de Commissions : appliquée** (`white-space:nowrap` à partir de 768 px).
- **B-13 · jargon « equipe.invitation_groupee » : appliquée** (« À allumer dans les interrupteurs »).
- **B-14 · nom : appliquée** (« validée par Will », nom à confirmer par lui).
- **Motif de modification de page (A-24) : appliquée** (même phrase que l'espace : « préciser le secteur dont vous parlez le plus »).

Fichiers : `console.html`, `CONTROLES.md`, `RESUME.md`, `SPEC-CHANGEMENTS.md`, `../donnees-communes.json`. Aucun changement hors `docs/maquettes-v10/` ; pnpm-lock.yaml non touché ; aucune PR.
