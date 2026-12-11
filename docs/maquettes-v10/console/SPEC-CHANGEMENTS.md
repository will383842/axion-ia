# Maquette console apporteurs : changements par rapport à la version validée

Base : `docs/maquettes-v10/validees/console.html`. Sortie : `console.html` (ce dossier). Tous les écrans validés restent en place ; seuls les points ci-dessous changent. Textes de 15 px au minimum (les styles à 14 px de la base passent à 15 px).

## 1. Fiche apporteur : trois onglets ajoutés (entre « Contrat » et « Activité »)

- **Documents** (nouveau) : recherche, filtres Tout / Contrat / Avenant / Pièces / Factures / Relevés, groupes classés du plus récent au plus ancien. Chaque ligne : nom, date, état, Ouvrir, Télécharger. État vide utile pour l'avenant (bouton « Lui proposer l'avenant »). Ancien contenu de « Dossier et pièces » inchangé.
- **Supports** (nouveau, lecture seule) : bandeau « Lecture seule », lien « Ouvrir tout son espace en lecture seule » (route `/[id]/espace`), ancres Fiches / Carte de visite / Bannières / Photos de profil. Mêmes visuels que l'espace : cinq fiches, carte recto et verso (« Collaboratrice Axion-IA.com », sans photo), bannières, photo de profil pour LinkedIn, Facebook, Instagram, TikTok.
- **Page web** (nouveau) : état « À valider », « Dernier regard de l'équipe », différences avec la page publiée, aperçu Ordinateur / Mobile, bouton « Valider et publier », « Demander une modification » (zone dépliable, e-mail à l'apporteur).

## 2. Argent

- **Commissions** : « Marquer versé… » devient « Virement fait… ». Le tiroir porte quatre gardes : 1 gel des virements, 2 choix du compte (seul un compte validé), 3 quatre derniers caractères de l'IBAN (aucun IBAN complet affiché), 4 montant égal au montant dû. Bouton fermé tant que les gardes ne sont pas vertes (exemples : d2 caractères manquants, d3 compte en changement). Nouvel état d'écran « Virements gelés » (bandeau, boutons fermés).
- Pastille **« Payé via la console » / « Payé via Telegram »** dans l'onglet Versées et dans les relevés. Aucune notion de tirelire.
- **Relevés** : « Ouvrir » mène au nouvel écran **Relevés de novembre 2026** (C-06) : une ligne par apporteur, même tiroir « Virement fait », pastilles, états vide, chargement, erreur, sans droit, gel.

## 3. Pages web des apporteurs

- Nouvel écran **Pages web à valider** (C-09) sous Apporteurs : filtres À valider / Modification demandée / Publiées, dernier regard de l'équipe, « Valider et publier ». Accès par « Autres pages » et par un bouton dans la liste des apporteurs.

## 4. Photos, modèles d'e-mails, challenges

- **Photos récentes** : inchangé (retrait de photo déjà présent), accessible aussi depuis « Autres pages ».
- **Modèles d'e-mails** : recherche, filtres Aux apporteurs / Aux entreprises présentées (5 modèles ajoutés d'après l'inventaire), aperçu Ordinateur / Mobile, historique des versions avec « Remettre cette version » et « Revenir au texte d'origine ».
- **Challenges** : carte « Affiche du challenge » (affiche A4 et PDF, absents des maquettes, présents dans le code) dans l'onglet Challenges.

## 5. Ajouts issus de l'inventaire (ECRANS-CONSOLE)

Écrans ou fonctions existants et absents de la base : détail des relevés par mois, pages web à valider, affiche des challenges, modèles pour les entreprises présentées, documents de la fiche. Restent hors maquette, à planifier : reprise des empreintes IBAN, contrôle du registre, affectation de force, régime de TVA, invitation groupée (déjà cités ailleurs ou sans changement visuel).

## 6. Repères techniques

Nouvelles commandes `B-CON-688` à `B-CON-783` (`a-creer` sauf fonctions déjà en code : `existe`). Aucun point d'exclamation, aucun mot interdit dans le texte visible. Contrôlé à 390 px et 1280 px (captures hors dépôt).
