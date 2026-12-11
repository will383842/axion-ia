# Corrections demandées par le second jury

Objectif : 9/10 ou plus sur chaque écran, pour chacun des huit juges. **P0** bloque la validation (défaut visible
mesuré au rendu, texte de travail à l'écran, correction annoncée faite et non faite, erreur de fait) ; **P1**
empêche d'atteindre 9 ; **P2** finition. Format : écran · élément · texte ou état actuel → changement demandé.

Règle nouvelle pour les deux maquettes : **le contrôle automatique doit aussi mesurer le rendu**, pas seulement la
feuille de style (taille calculée des textes, SVG compris, à 360 et 1280 px ; débordement horizontal ; chevauchement
des libellés de la barre du bas). Les défauts P0 ci-dessous ont tous échappé au contrôle actuel.

## A. Espace apporteur (`docs/maquettes-v10/espace/espace.html`)

### P0

1. **Tous les écrans, téléphone · barre du bas.** Actuel : à 18 px, « Entreprises » et « Commissions » se
   chevauchent, « Journée IA » passe sur deux lignes (cadre de 360 px). → Libellés courts et sans chevauchement :
   « Accueil · Journée · Entreprises · Argent · Plus », ou icône seule + libellé sur une ligne avec 72 px par
   onglet ; vérifier par capture à 360 px.
2. **E-02 Accueil, E-04 Mes entreprises · date de réservation.** Actuel : « Réservée jusqu'au 1ᵉʳ février 2027 »
   en `white-space:nowrap` sort de la carte (jusqu'à 459 px pour 360). → Autoriser le retour à la ligne, ou
   « Jusqu'au 1ᵉʳ févr. 2027 ».
3. **E-04 Mes entreprises · cartes.** Actuel : la date est écrite deux fois par carte (sous le nom, puis sous la
   barre) ; les entreprises protégées affichent « Protégée jusqu'au 14 avril 2027 » puis « Réservée jusqu'au
   14 avril 2027 ». → Une seule date par carte, et le bon mot (« Protégée jusqu'au … »).
4. **E-23 La Journée IA · Bras droit IA.** Actuel : « Texte de Will à fournir : ce que c'est, en mots de
   dirigeant. » visible par l'apporteur. → Le texte de Will ; à défaut, retirer la ligne de l'écran et garder la
   note dans la SPEC.
5. **E-24 Rendez-vous · actions.** Actuel : « Voir l'entreprise » seulement sur la ligne annulée (Boulangerie
   Moreau) ; Imprimerie Lumière (prévu), Garage du Pont et Cabinet Leroy Expertise (tenus) n'ont aucune action. Le
   RESUME des auteurs dit le contraire. → « Voir l'entreprise » sur chaque ligne (ou toute la carte cliquable).
6. **Genre · accords au masculin pour Camille.** Actuel : « Quand vous êtes prêt » (E-19, état « tout fait »),
   « Être trouvé près de chez vous » (E-19, Page Facebook pro), « Vous serez déconnecté de tous vos liens » (E-15,
   confirmation), « vous êtes payé au plus tard » (E-16). → Tournures neutres : « Quand vous voulez : elle vous est
   réservée 60 jours », « Que l'on vous trouve près de chez vous », « Tous vos liens seront coupés », « le
   versement arrive au plus tard le … ». Passer tout le texte de l'espace au crible « vous êtes / serez + participe ».

### P1

7. **Genre · état neutre.** Actuel : aucun. → Ajouter un état « présentée comme : neutre » (`presenteeComme:
"neutre"`) sur E-10 Carte, E-14 signature, E-17 Ma page web et E-08 visuels, avec la mention neutre retenue
   par Will (à décider : par exemple « Équipe Axion-IA.com »), et les couleurs neutres prévues par le code.
8. **E-10 Carte · accord.** Actuel : « Accord de la mention : Collaboratrice / Collaborateur » choisi sur la carte.
   → Le choix lit et écrit `presenteeComme` : une seule réponse pour la carte, la page web, les affiches et les
   visuels ; l'écrire sous le choix (« Utilisé partout : carte, page web, visuels »).
9. **E-15 Mon compte · carte « Ma TVA ».** Actuel : affichée deux fois dans l'état rempli (en tête, puis après Ma
   photo). → Une seule fois, après Mon compte bancaire.
10. **E-15 Mon compte · adresse technique.** Actuel : « Page ouverte depuis le lien de l'e-mail :
    /apporteur/dossier/compte/[demande]/[signature]. » dans l'écran. → Retirer de l'écran ; la mettre en note de
    maquette (bloc d'annotation) ou dans la SPEC.
11. **E-15 Mon compte · avenant.** Actuel : « Version 2, publiée le 4 décembre 2026 » et un texte d'article
    inventé, sans mention d'exemple. → « Avenant 2.8 » comme le code et la console, et un bandeau de maquette
    « Texte d'exemple » ; le vrai texte vient de `ContratLisible`.
12. **E-23 · garantie.** Actuel : condition de l'ancienne garantie (« le décideur et les personnes prévues sont
    présents pendant l'audit »). → Faire valider par Will la condition de la garantie « 10 000 € HT » ; puis
    l'inscrire d'abord dans la charte (§ 17) et dans `journee-ia-commun.ts`, ensuite dans la maquette.
13. **E-16 Prime du mois · états autres que « rempli ».** Actuel : 228 à 615 mots visibles (temps fort 615,
    complet 552, année 332, premier jour 311, clos 303). → Même tête de 3 lignes dans chaque état ; tout le reste
    replié ; 150 mots visibles au plus par état.
14. **E-02 Accueil · état rempli.** Actuel : 524 mots visibles (480 à 524 dans 3 états sur 5). → Garder « À faire
    maintenant », Mon activité en bref, Mes entreprises en cours ; replier « Ce que rapporte une Journée IA » et le
    bloc Prime du mois ; viser 250 mots. Retirer la redite « Montants HT. … Montants hors taxes (HT). ».
15. **`/avenant-page` · écran manquant.** Actuel : absent (inventaire : « Avenant — Demandes reçues par votre
    page », E9a). → Le dessiner (lecture, 3 points, accepter / décliner) ou le déclarer hors périmètre dans la SPEC
    avec la raison.
16. **E-21 · Règlements précédents.** Actuel : ouvre une infobulle de maquette. → Écran de liste (titre, période,
    « Lire ») pour `/challenge/reglements`.
17. **E-17 Ma page web · retrait.** Actuel : bouton « Retirer ma page web » sans suite. → État « Retirer ma page
    web ? » (conséquence en une phrase, « Retirer », « Annuler ») puis « Votre page est retirée ».
18. **E-17 · liaisons front/back.** Actuel : 30 boutons, 0 « existe ». → Marquer `existe` (éteint par
    `equipe.ma_page_v2`) ce que le code a déjà : aperçu, « C'est bon pour moi » (`validerApercuAction`), corriger,
    retirer (`retirerMaPageAction`). Relire de même E-20 Ma photo (6 %) et E-19 Bien démarrer (309 « propose »).
19. **E-03 Mon activité · graphiques au téléphone.** Actuel : textes SVG rendus à 17,4 px à 390 px. → Taille du
    texte SVG calculée pour rester ≥ 18 px après réduction (ou valeurs écrites en HTML sous le graphique).

### P2

20. **E-17 · aperçu.** Actuel : l'avatar porte « H » devant « Camille Roux ». → « CR » (ou la photo).
21. **E-02 · Premiers pas.** Actuel : « Vos 120 jours partent de cette date, ou de votre signature si elle est plus
    tardive. » → « Vous avez 120 jours à partir de cette date (ou de votre signature, si elle est plus tardive). »
22. **E-05 Mes commissions.** Actuel : « Pourquoi ce montant ? » sur chacune des 8 lignes. → Une seule explication
    en tête de liste, et le détail d'une ligne au clic sur son montant.
23. **Pied de page.** Actuel : « Maquette v4.0 (espace) » et, dans la SPEC, la section « Limites » qui annonce
    encore 14 px. → « v4.1 » ; supprimer la ligne périmée de la SPEC au lieu de la contredire plus bas.
24. **Ponctuation.** 19 points-virgules dans le texte visible (ex. « le palier le plus haut atteint est payé ; les
    montants ne s'additionnent pas »). → Deux phrases.

## B. Console des apporteurs (`docs/maquettes-v10/console/console.html`)

### P0

1. **Écrans « Existant » (9) et « Lot 3 ».** Actuel : titre et adresse seulement (non fait au premier tour). →
   Capture de la console réelle posée dans le nouveau cadre, avec ses états ; pour le Registre, « Contrôle du
   registre ». Sans captures, ces écrans ne peuvent pas être jugés et restent sous 7.
2. **C-06 Commissions, cadre 1280 px.** Actuel : colonne d'action (« Qualifier… ») et filtre « Commandes à
   attribuer » coupés à droite, rail déplié. → Tableau qui tient en 1280 px (colonne Produit fusionnée avec
   Entreprise, action en icône + libellé court) ou défilement horizontal visible ; vérifier les autres tableaux
   au même cadre.
3. **Parité de Camille avec l'espace.** Actuel : attestation de vigilance « déposée le 08/12, à vérifier »
   (console) contre « À fournir » et « Une attestation est à déposer » (espace, état rempli) ; « Ventes 8, 6
   trouvées par elle » contre 7 lignes (6 trouvées par elle) dans Mes commissions de l'espace ; texte de la page web
   « Je présente Axion-IA.com aux dirigeants… » contre « J'aide les dirigeants de Lyon… » ; « Pièce d'identité
   Acceptée » contre « Validée ». → Mêmes faits des deux côtés (ou un état de l'espace « attestation déposée, en
   vérification » qui correspond).

### P1

4. **Genre.** Actuel : « Camille Roux Actif » (liste et fiche) ; « signé = signé par lui » (Pilotage). →
   « Active » (accord selon `presenteeComme`, « Actif » au neutre) ; « signé par la personne ».
5. **Fiche apporteur · `presenteeComme`.** Actuel : jamais affiché. → Ligne « Présentée comme : elle » dans
   l'en-tête de la fiche (valeurs elle / lui / neutre), avec « Changer » ; un apporteur d'exemple au neutre dans la
   liste.
6. **C-02 Pilotage · longueur.** Actuel : ~1 590 mots visibles par état. → « À faire maintenant » et « Les chiffres
   clés » ouverts ; Recrutement, Activité et argent, Origine, Animation, Cohortes, Retours, Contrôle repliés ;
   viser 300 mots visibles.
7. **C-02 Pilotage · graphiques au téléphone.** Actuel : textes SVG rendus à 14,5 px à 390 px. → ≥ 15 px après
   réduction.
8. **Fiche · « Fin de contrat ».** Actuel : « Résilier le contrat… » et neutralisation seulement ; note « la
   maquette ne les redessine pas ». → Dessiner ou lister avec leur emplacement : état du Kbis (`EtatKbis`), retrait
   du réseau (`RetraitDuReseau`), renvoi de la notification de résiliation, lien d'archive ; retirer la note de
   maquette de l'écran.
9. **C-04 Apporteurs · invitation groupée.** Actuel : absente. → Bouton et tiroir « Inviter à créer sa page » pour
   plusieurs apporteurs (`equipe.invitation_groupee`), éteint par défaut.
10. **C-06 Comptes bancaires · pages de demande.** Actuel : liste seulement. → Détail d'une demande, RIB, nouvelle
    demande au nom de l'apporteur.
11. **C-07 Modèles d'e-mails.** Actuel : 43 modèles sur 61. → Les 18 restants, ou la liste de ceux qui sont exclus
    et pourquoi.
12. **`SPEC-CHANGEMENTS.md` de la console.** Actuel : « cinq fiches », filtre « Aux entreprises présentées », « hors
    maquette : affectation de force, régime de TVA ». → La remettre d'accord avec l'écran.
13. **Liaisons front/back.** Actuel : Retours 2 % de boutons « existe » (66 « a-creer »), Pilotage 18 %, Photos
    récentes 22 %, Challenges 30 %. → Pour chaque bouton « a-creer », le lot prévu ; ce qui n'est prévu dans aucun
    lot sort de la maquette.

### P2

14. **C-06 · tuile.** « Attente vigilance » → « En attente de l'attestation de vigilance ».
15. **C-07 Challenges et primes · longueur.** Jusqu'à 541 mots visibles. → Replier les tuiles secondaires.

## C. Commun aux deux maquettes

1. **P0 · contrôle au rendu.** Ajouter au contrôle automatique une passe navigateur (tailles calculées, SVG
   compris ; débordement ; chevauchement des libellés) aux deux largeurs. Le contrôle actuel rend « 0 écart » sur
   une barre de navigation illisible.
2. **P1 · jeu de données unique** (non fait au premier tour) : un seul fichier d'exemple lu par les deux maquettes.
3. **P1 · charte d'abord.** La nouvelle offre (« Au moins 10 000 € HT de gains identifiés par an, sinon la journée
   est remboursée », Le Bras droit IA, échange sans durée) n'est ni dans la charte ni dans `main`
   (`journee-ia-commun.ts` : « 3 fois le prix » ; `guide-conviction.ts` : « Diagnostic IA gratuit, 45 minutes »).
   Décision de Will, puis charte (§ 17), puis constantes, puis intégration des écrans.
4. **P1 · genre.** Une règle écrite pour les deux maquettes : toute phrase adressée à l'apporteur est neutre ou
   accordée par `presenteeComme`, jamais par le prénom ; un exemple de chaque cas (elle, lui, neutre).
