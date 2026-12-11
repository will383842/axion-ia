# RESUME — maquette espace v4.2 (jury 3, section A de CORRECTIONS.md + section C)

Légende : **appliquée**, **partielle**, **non appliquée** (avec la raison). Contrôles par script (grep) et au rendu : voir `CONTROLES.md`.

## P0

1. Barre du bas sur ordinateur : **appliquée.** La requête de conteneur `@container app (min-width:768px)` est reposée en dernière règle de la feuille. Mesuré à 1280 px : `display:none` (elle était `flex`).
2. Parcours « Bien démarrer » : **appliquée.** Même liste de 5 étapes sur l'Accueil du premier jour (et « commencer ») et en tête de E-19, chacune avec une phrase, un bouton et une case cochée quand elle est faite ; le détail de E-19 est réordonné (photo, page web, carte, Facebook, Instagram, LinkedIn, TikTok, fiches, signature). L'étape 5 compte pour faite dans les états « rempli », « terminé » et « rangé ». La photo est une sous-étape de l'étape 1 (note « La photo est faite. Il reste un court texte. »).
3. Vistaprint : **appliquée**, lien à confirmer. Bouton « Commander chez Vistaprint » (lien sortant, nouvel onglet) sur E-08, E-10 et le parcours, avec le fichier à envoyer et 3 étapes. Le lien est `vistaprint.fr` d'exemple ; décision de Will et charte (§ 17) à venir (SPEC § 15).
4. Affiches : **appliquée.** Section « Affiches » dans E-08, miniatures A4 et A3 téléchargeables, nom, photo, QR, « Votre contact Axion-IA.com », interrupteur `equipe.apporteur_affiche_journee_ia`, état « Affiches éteintes ».
5. Données cohérentes, texte provisoire : **appliquée.** « (formule à valider par Will) » retiré de E-10 (3 états), garantie et Bras droit IA aux textes donnés, condition de l'ancienne garantie retirée.
6. Mon activité en bref : **appliquée.** Grille à écart de 16 px, chiffres empilés au téléphone, montants avec espace fine insécable (`1&#8239;000&nbsp;€`) dans tout le texte.
7. E-17 aperçu : **appliquée.** Nom et initiales suivent la personne (Hugo Martin · HM · Collaborateur ; Camille Roux · CR · Collaboratrice).
8. Attestation de vigilance : **partielle.** L'espace garde « En vérification » (fait écrit dans `DONNEES-EXEMPLE.md`). La console est sur une autre branche : à aligner. Pas de fichier unique lu par les deux maquettes.

## P1

9. « Corriger ma page web » : **appliquée**, contrôle du pied insensible à la casse.
10. Bras droit IA : **appliquée** (texte donné par la consigne).
11. Garantie : **partielle.** Texte d'écran changé ; charte, `journee-ia-commun.ts` et décision de Will restent à faire.
12. État neutre hors carte : **partielle.** Le libellé devient « Comment vous présenter » ; la mention « Équipe » neutre s'applique déjà à la signature, à l'aperçu et aux visuels par l'accord `n`. Les couleurs neutres ne sont pas redessinées (le code les rend `null`).
13. Date coupée de la liste compacte : **appliquée.**
14. Menu « Pour moi » : **appliquée.** Renommé « Mes réseaux et outils » (« Réseaux et outils » dans le rail) ; « Bien démarrer » en tête de « Plus ». Facebook et LinkedIn : 2 clics depuis l'Accueil par le parcours (Facebook) ; LinkedIn reste à 3 clics, non mesuré.
15. LinkedIn : **appliquée.** Bloc « Publier sur LinkedIn » dans Mes réseaux, qui renvoie aux publications.
16. E-25 : **appliquée.** Boutons à `existe`, « Avenant 2.8 » comme dans E-15 et dans le code (non relu contre la console).
17. Liaisons restantes : **non appliquée.** Relecture un par un contre l'inventaire non faite (309 `propose` dans Bien démarrer, etc.) ; le lot prévu n'est pas écrit.
18. Jour du versement : **appliquée** avec une valeur d'exemple (« le 5 janvier 2027 ») ; la règle exacte est à lire dans le code (SPEC § 15).
19. Contrôle automatique : **appliquée.** Le pied mesure au rendu la barre du bas, les textes qui se touchent et la taille calculée, et le contrôle « Ma page » est insensible à la casse.

## P2

20. Pastille `.bn` : **appliquée** (rognée par sa carte).
21. Barre du bas à 360 px : **appliquée**, écart d'au moins 8 px relu sur capture, police inchangée.
22. Avatar : **appliquée.** Initiales centrées.
23. Arrivée par adresse : **appliquée.** `scroll-margin-top` de 88 px.
24. Motif de modification : **appliquée.** « Pouvez-vous retirer le nom de la ville dans le titre ? », comme la console.

## Commun (C)

- C1, jeu de données unique : **partielle**, voir 8.
- C2, charte d'abord : **non appliquée.** Décision de Will, puis charte.
- C3, contrôle au rendu : **appliquée** (largeurs 360, 390, 640, 1280, `CONTROLES.md`).

Fichiers : `espace.html`, `SPEC-CHANGEMENTS.md`, `DONNEES-EXEMPLE.md`, `CONTROLES.md`, `RESUME.md`.
