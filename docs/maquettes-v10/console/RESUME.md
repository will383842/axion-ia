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
