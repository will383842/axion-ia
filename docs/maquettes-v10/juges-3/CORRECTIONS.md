# Corrections demandées par le troisième jury

Objectif : 9 ou plus sur chaque écran, sur chaque critère, et sur la moyenne. **P0** bloque (défaut visible au
rendu, texte de travail à l'écran, exigence de la consigne non tenue, donnée fausse) ; **P1** empêche d'atteindre
9 ; **P2** finition. Format : écran · élément · texte ou état actuel → changement demandé.

## A. Espace apporteur (`docs/maquettes-v10/espace/espace.html`)

### P0

1. **Tous les écrans, ordinateur · barre du bas.** Actuel : à 1024, 1280, 1440 et 1920 px, la barre du téléphone
   (« Accueil · Journée · Entreprises · Argent · Plus ») s'affiche en plus du panneau latéral et couvre le bas de
   chaque page. Cause : `@container app (min-width:768px){.barre-bas{display:none}}` est annulée par les règles
   `.barre-bas{display:flex}` et `.barre-bas{display:grid}` écrites plus bas. → Placer la requête de conteneur
   après ces règles (ou les mettre dans `@container app (max-width:767px)`) ; vérifier par capture à 1280 px.
2. **E-02 Accueil et E-19 Bien démarrer · ordre du parcours.** Actuel : Accueil « Pour démarrer, 3 étapes : Ma
   photo, Ma page web, Ma première entreprise » ; Bien démarrer : photo, page web, carte, fiches, LinkedIn,
   Facebook, signature, Instagram, TikTok. → Même liste aux deux endroits, visible dès l'Accueil du premier jour :
   **1. Ma page web** (la photo en est la première sous-étape) · **2. Ma carte de visite (Vistaprint)** · **3. Ma
   page Facebook pro**, puis Instagram, LinkedIn, TikTok · **4. Mes supports** (affiches, bannières, photos de
   profil) · **5. Ma première entreprise**. La signature d'e-mail et les fiches rejoignent l'étape 4.
3. **E-10 Carte, E-08 Mes supports · Vistaprint.** Actuel : 0 mention ; « Faire imprimer mes cartes » ouvre une bulle
   « un imprimeur, en ligne ou près de chez vous ». → Bouton « Commander chez Vistaprint » (lien sortant, PDF prêt
   avec marge de coupe, 3 étapes : télécharger, ouvrir Vistaprint, déposer le PDF) ; décision de Will sur le lien
   et l'éventuel partenariat à inscrire d'abord dans la charte.
4. **E-08 Mes supports · affiche.** Actuel : aucune affiche ; le code a l'affiche Journée IA de l'apporteur
   (`equipe.apporteur_affiche_journee_ia`, `supports/__tests__/affiche-journee-ia.spec.tsx`). → Section
   « Affiches » : affiche Journée IA (A4, A3), aperçu, « Télécharger », état éteint par l'interrupteur.
5. **E-02 Accueil · « Mon activité en bref ».** Actuel : à 360 et 1280 px, « entreprises » touche « rendez- »
   (« entreprisesrendez-vous ») ; « 1 000 € HT » se coupe entre « 1 » et « 000 ». → Trois colonnes à largeur
   égale avec un écart d'au moins 12 px (ou chiffres empilés au téléphone) ; espace insécable fine dans les
   montants (`1&#8239;000&nbsp;€`), dans tout le fichier.
6. **E-10 Carte · texte de travail.** Actuel : « Au neutre, la mention est « Équipe Axion-IA.com » (formule à valider
   par Will) ». → Retirer « (formule à valider par Will) » de l'écran ; la note va dans la SPEC.
7. **E-17 Ma page web · aperçu (état d'arrivée, persona Hugo).** Actuel : avatar « H », nom « Camille Roux »,
   « Collaborateur Axion-IA.com · Lyon ». → Les données de la personne affichée : « Hugo … · Collaborateur » pour
   Hugo, « Camille Roux · Collaboratrice » pour Camille, avec ses initiales.
8. **E-15 Mon compte ↔ console · attestation de vigilance.** Actuel : « En vérification » dans l'espace, « À fournir
   · Pas encore déposée par Camille » dans la console (écart inversé depuis le jury 2). → Un seul fait, dans un seul
   fichier de données lu par les deux maquettes.

### P1

9. **E-17 · « Ma page » sans « web ».** Actuel : bouton « Corriger ma page » (état « Une modification est
   demandée »). → « Corriger ma page web ». Rendre le contrôle du pied insensible à la casse (`/ma page(?! web)/gi`).
10. **E-23 La Journée IA · Bras droit IA.** Actuel : « Le Bras droit IA · Offert 1 an », sans explication. → Une
    phrase de Will en mots de dirigeant ; à défaut, retirer la tuile.
11. **E-23 · garantie.** Actuel : condition de l'ancienne garantie, offre absente de la charte. → Décision de Will,
    puis charte (§ 17), puis `journee-ia-commun.ts`, puis l'écran (inchangé depuis le jury 2).
12. **État neutre hors carte.** Actuel : seulement E-10. → États « Présentée comme : neutre » sur E-14 signature,
    E-17 aperçu, E-08 visuels (mention, couleurs) ; libellé du choix « Comment vous présenter » (le mot
    « Présentée » est accordé au féminin pour tous).
13. **E-02 Accueil, liste compacte · date coupée.** Actuel : « Réservée jusqu'au 29 décembre 2026 » coupée à 360 px
    (`.ec-jc`, `overflow:hidden`). → Retour à la ligne, comme dans l'état rempli.
14. **Menu « Pour moi ».** Actuel : réseaux, publications, Bien démarrer et Ma photo rangés sous « Pour moi » ; au
    téléphone, Facebook est à 4 clics. → Renommer « Mes réseaux et outils », ou mettre « Bien démarrer » en tête de
    « Plus » ; viser 2 clics pour Facebook et LinkedIn depuis l'Accueil.
15. **E-11 Publications ↔ E-14 Mes réseaux · LinkedIn.** Actuel : « publier sur LinkedIn » est dans Publications,
    le profil dans Mes réseaux, sans lien entre les deux. → Dans Mes réseaux → LinkedIn, un bloc « Publier sur
    LinkedIn » qui renvoie aux publications à relayer.
16. **E-25 · liaisons et version.** Actuel : 2 boutons `a-creer`, « Avenant 2.9 ». → `existe` (#3215, E9a) ; version
    lue dans le code et la même que dans la console.
17. **Liaisons restantes.** Actuel : Bien démarrer 15 % `existe` (309 `propose`), Ma liste 7 %, Trouver 11 %,
    Ma photo 26 %. → Relire contre l'inventaire ; pour chaque `propose` ou `a-creer`, le lot prévu.
18. **E-05 Mes commissions · jour du versement.** Actuel : « Versement prévu en janvier 2027 ». → Le jour, comme
    pour la prime (« au plus tard le … »), ou la règle écrite une fois (« le 5 du mois suivant »).
19. **Contrôle automatique.** Actuel : « 0 écart » au pied malgré les défauts 1, 5, 9. → Ajouter la mesure au rendu
    (barre du bas cachée à ≥ 768 px, chevauchement de deux nœuds de texte, contrôle insensible à la casse).

### P2

20. **E-18 Pour moi · pastille.** Actuel : pastille `.bn` coupée à droite (383 px à 360, 406 px à 390). → La garder
    dans sa carte.
21. **Barre du bas à 360 px.** Actuel : 5 px entre deux libellés. → 8 px au moins, en réduisant les marges internes des
    onglets, jamais la police (18 px minimum).
22. **En-tête du téléphone · avatar.** Actuel : initiale « H » décalée en haut à gauche du cercle. → Centrée.
23. **Arrivée par l'adresse d'un écran.** Actuel : le titre (« Bonjour Camille ») passe sous l'en-tête collant. →
    `scroll-margin-top` égal à la hauteur de l'en-tête.
24. **E-17 ↔ console · motif de modification.** Actuel : « préciser le secteur… » (espace) contre « retirer le nom de
    la ville dans le titre » (console). → Même motif.

## B. Console des apporteurs (`docs/maquettes-v10/console/console.html`)

### P0

1. **Fiche apporteur ↔ espace · attestation de vigilance.** Voir A-8.
2. **Écrans « Existant » (9).** Actuel : schémas « d'après le code », un seul état, bandeau « À remplacer par une
   capture ». → Captures de la console réelle dans le nouveau cadre, avec états vide, erreur et sans droit ; à
   défaut, Will accepte par écrit que ces écrans soient jugés hors maquette.

### P1

3. **C-02 Pilotage · longueur.** Actuel : 389 mots visibles. → 300 au plus : « À faire maintenant » et les quatre
   compteurs ouverts, le reste replié.
4. **C-07 Challenges et primes · longueur.** Actuel : 502 mots, 12 onglets. → Onglet d'arrivée réduit à « À faire
   maintenant », primes à valider et challenge en cours ; 250 mots ; calendrier, import, produits, interrupteurs
   regroupés sous « Réglages ».
5. **C-07 · contrôles avant validation.** Actuel : récapitulatif, « Voir comme l'apporteur », aperçu de l'e-mail ;
   aucun contrôle automatique. → Liste cochée avant « Valider » : dates sans chevauchement avec un autre
   challenge, budget calculé, produits éligibles enregistrés, règlement rédigé, date d'annonce future ; bouton
   « Valider » fermé tant qu'une ligne est rouge.
6. **Interdits.** Actuel : aucun écran ni libellé. → Préciser avec Will ce que recouvre « interdits » (entreprises
   non déclarables, personnes écartées du recrutement) ; dessiner la liste, l'ajout, le retrait et le motif.
7. **Liaisons par lot.** Actuel : Retours 2 % `existe` (66 `a-creer`), Pilotage 18 %, Photos 22 %, Challenges 25 %.
   → Lot prévu pour chaque `a-creer` ; ce qui n'est dans aucun lot sort de la maquette.
8. **C-07 Modèles d'e-mails · 18 gabarits.** Actuel : « la liste exacte reste à relever dans le code ». → La liste
   des 18 noms, avec la raison de chacun.
9. **Fiche apporteur · 360 px.** Actuel : le document défile de 13 px. → Rien ne dépasse 360 px.
10. **Rail · cibles.** Actuel : « Studio », « Usine à contenu », « Calendrier éditorial », « Rendez-vous », « Agenda »,
    « À traiter », « Prospection » à 33 px. → 44 px.

### P2

11. **Fiche · « À faire pour Camille ».** Actuel : trois boutons de largeurs et de départs différents. → Colonne
    d'action de largeur fixe, boutons alignés à droite.
12. **C-06 Commissions · pastilles.** Actuel : « À qualifier » et « Trouvée par l'apporteur » sur deux lignes à
    1280 px. → `white-space:nowrap` ou libellé court (« Par l'apporteur »).
13. **C-04 Apporteurs · jargon.** Actuel : « Réglage « equipe.invitation_groupee » ». → « Fonction éteinte par
    défaut ; à allumer dans les interrupteurs ».
14. **C-07 · nom.** Actuel : « note de risques du pilote validée par Williams ». → Vérifier le nom (Will ?).

## C. Commun

1. **P0 · un seul jeu de données** lu par les deux maquettes (demandé aux jurys 1 et 2, toujours absent) : vigilance,
   motif de modification, version d'avenant en dépendent.
2. **P1 · charte d'abord** : la nouvelle offre (10 000 € HT, Bras droit IA, échange sans durée), Vistaprint et la
   mention neutre « Équipe Axion-IA.com » s'écrivent d'abord dans la charte (§ 17), sur décision de Will.
3. **P1 · contrôle au rendu** dans les deux pieds de contrôle : tailles calculées, chevauchement de textes, éléments
   visibles qui ne devraient pas l'être (barre du bas sur ordinateur), aux largeurs 360, 390, 640 et 1280.
