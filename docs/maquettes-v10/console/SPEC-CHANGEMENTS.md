# Maquette console apporteurs : changements par rapport à la version validée

Base : `docs/maquettes-v10/validees/console.html`. Sortie : `console.html` (ce dossier). Tous les écrans validés restent en place ; seuls les points ci-dessous changent. Textes de 15 px au minimum (les styles à 14 px de la base passent à 15 px).

## 1. Fiche apporteur : trois onglets ajoutés (entre « Contrat » et « Activité »)

- **Documents** (nouveau) : recherche, filtres Tout / Contrat / Avenant / Pièces / Factures / Relevés, groupes classés du plus récent au plus ancien. Chaque ligne : nom, date, état, Ouvrir, Télécharger. État vide utile pour l'avenant (bouton « Lui proposer l'avenant »). Ancien contenu de « Dossier et pièces » inchangé.
- **Supports** (nouveau, lecture seule) : bandeau « Lecture seule », lien « Ouvrir tout son espace en lecture seule » (route `/[id]/espace`), ancres Fiches / Carte de visite / Bannières / Photos de profil. Mêmes visuels que l'espace : neuf fiches (carte en tête), carte recto et verso (« Collaboratrice Axion-IA.com », sans photo), bannières, photo de profil pour LinkedIn, Facebook, Instagram, TikTok.
- **Page web** (nouveau) : état « À valider », « Dernier regard de l'équipe », différences avec la page publiée, aperçu Ordinateur / Mobile, bouton « Valider et publier », « Demander une modification » (zone dépliable, e-mail à l'apporteur).

## 2. Argent

- **Commissions** : « Marquer versé… » devient « Virement fait… ». Le tiroir porte quatre gardes : 1 gel des virements, 2 choix du compte (seul un compte validé), 3 quatre derniers caractères de l'IBAN (aucun IBAN complet affiché), 4 montant égal au montant dû. Bouton fermé tant que les gardes ne sont pas vertes (exemples : d2 caractères manquants, d3 compte en changement). Nouvel état d'écran « Virements gelés » (bandeau, boutons fermés).
- Pastille **« Payé via la console » / « Payé via Telegram »** dans l'onglet Versées et dans les relevés. Aucune notion de tirelire.
- **Relevés** : « Ouvrir » mène au nouvel écran **Relevés de novembre 2026** (C-06) : une ligne par apporteur, même tiroir « Virement fait », pastilles, états vide, chargement, erreur, sans droit, gel.

## 3. Pages web des apporteurs

- Nouvel écran **Pages web à valider** (C-09) sous Apporteurs : filtres À valider / Modification demandée / Publiées, dernier regard de l'équipe, « Valider et publier ». Accès par « Autres pages » et par un bouton dans la liste des apporteurs.

## 4. Photos, modèles d'e-mails, challenges

- **Photos récentes** : inchangé (retrait de photo déjà présent), accessible aussi depuis « Autres pages ».
- **Modèles d'e-mails** : recherche, filtres Dossier et contrat / Entreprises présentées (à l'apporteur) / Argent / Page web / Challenges (5 modèles de présentation ajoutés d'après l'inventaire ; 43 modèles listés, 20 gabarits du code exclus de l'écran, listés un par un avec leur raison sous le tableau (recalculés au troisième tour contre `catalogue.ts`)), aperçu Ordinateur / Mobile, historique des versions avec « Remettre cette version » et « Revenir au texte d'origine ».
- **Challenges** : carte « Affiche du challenge » (affiche A4 et PDF, absents des maquettes, présents dans le code) dans l'onglet Challenges.

## 5. Ajouts issus de l'inventaire (ECRANS-CONSOLE)

Écrans ou fonctions existants et absents de la base : détail des relevés par mois, pages web à valider, affiche des challenges, modèles pour les entreprises présentées, documents de la fiche. Dessinés au second tour : affectation de force, rectificatif, régime de TVA, invitation groupée (fiche liste Apporteurs, éteinte par défaut), contrôle du registre, mise à jour des empreintes IBAN, fin de contrat (Kbis, retrait du réseau, notification, archive), pages de demande de compte bancaire. Les gabarits exclus des modèles d'e-mails sont listés (20, avec la raison de chacun).

## 6. Repères techniques

Nouvelles commandes `B-CON-688` à `B-CON-783` (`a-creer` sauf fonctions déjà en code : `existe`). Aucun point d'exclamation, aucun mot interdit dans le texte visible. Contrôlé à 390 px et 1280 px (captures hors dépôt).

## 7. Second jury (corrections de CORRECTIONS.md, section B et C)

- **Challenges et primes** : nouvel onglet « Valider un challenge » (récapitulatif, « Voir comme l'apporteur » Ordinateur et Mobile avec l'escalier d'avancement, e-mail d'annonce tel que reçu, page publique, contrôles de conformité, états Brouillon / À valider / Publié / Terminé / Primes à valider, puis « Valider et publier »).
- **Écrans « Existant »** : redessinés en schéma d'après le code, avec données d'exemple et état vide ; à remplacer par des captures de la console réelle. Le Registre s'appelle « Contrôle du registre ».
- **Pilotage** : « À faire maintenant » et « Les chiffres clés » ouverts, huit autres blocs repliés (« Ouvrir … »).
- **Genre** : ligne « Présentée comme » dans la fiche et la liste (elle, lui, neutre), accord de « Actif / Active » d'après cette mention, jamais d'après le prénom.
- **Camille** : mêmes faits que l'espace (vigilance à fournir, 7 ventes dont 6 trouvées par elle, identité « Validée », texte de page « J'aide les dirigeants de Lyon… »).
- **Graphiques au téléphone** : textes des SVG calculés pour rester à 15 px ou plus après réduction (mesuré à 390 px).
- **Commissions à 1280 px** : colonne Produit fusionnée avec Entreprise, filtres à la ligne ; aucun tableau de la console ne dépasse son cadre à 1280 px.

## Troisième tour (jury 3)

- **Interdits (C-10, nouvel écran).** Deux listes : entreprises non déclarables, personnes écartées du recrutement ; ajout (motif obligatoire), retrait (motif), états vide, chargement, erreur, sans droit. Le périmètre exact du mot « interdits » reste à confirmer par Will ; aucune table de ce nom n'existe dans `prisma/schema.prisma`, l'écran est donc à créer.
- **Challenges (C-07).** Onglet d'arrivée « À faire maintenant » (primes à valider, challenge à valider, challenge en cours) ; calendrier, import, produits, règlements, interrupteurs, annonce et modèles regroupés sous « Réglages » ; « Contrôles avant validation » cochés par la console (dates, budget, produits éligibles, règlement, date d'annonce) avec « Valider et publier » fermé si une ligne est rouge.
- **Mention neutre « Équipe Axion-IA.com »** : voir la charte (§ 17) ; la note « formule à valider » reste ici, jamais à l'écran.
- **Un seul jeu de données** : `docs/maquettes-v10/donnees-communes.json` (vigilance « En vérification », motif de modification de page, avenant 2.8 lu dans le code). La maquette de l'espace doit le lire aussi (branche `dc/v10-maquette-espace`, hors de ce lot).
- **Liaisons par lot** : chaque élément `a-creer` porte `data-lot` (C-L1 Pilotage et retours · C-L2 Apporteurs, fiche, pages web, interdits · C-L3 Entreprises et registre · C-L4 Argent · C-L5 Challenges · C-L6 Modèles d'e-mails · C-L7 Photos · C-L8 Recrutement · C-L9 Cadre et divers). Découpage proposé, à valider par Will.
