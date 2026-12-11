# RESUME — maquette espace v4.1 (jury 2, section A de CORRECTIONS.md + section C)

Légende : **appliquée**, **partielle**, **non appliquée** (avec la raison). Contrôles par script (grep) et au rendu : voir `CONTROLES.md`.

## P0

1. Barre du bas au téléphone : **appliquée.** Libellés « Accueil · Journée · Entreprises · Argent · Plus » (noms complets en `aria-label`), barre en flex, pastille d'icône de 44 px. Mesurée à 360 px : les cinq libellés tiennent chacun sur une ligne, sans chevauchement (écarts de 5 px au plus serrés).
2. Date de réservation qui sort de la carte (E-02, E-04) : **appliquée.** Retour à la ligne autorisé (`.jl` ne force plus `nowrap`).
3. E-04, une seule date par carte, bon mot : **appliquée.** La ligne en double sous le nom est retirée (39 occurrences) ; les entreprises protégées disent « Protégée jusqu'au … » partout.
4. E-23, « Texte de Will à fournir » : **appliquée.** Ligne retirée de l'écran ; la note reste dans la SPEC (§ 14).
5. E-24, « Voir l'entreprise » : **appliquée.** Présent sur les quatre lignes (prévu, tenus, annulé).
6. Genre, accords au masculin : **appliquée.** « Quand vous voulez », « Que l'on vous trouve près de chez vous », « Tous vos liens seront coupés », « le versement arrive au plus tard le … », « votre régime est « non assujetti » », « Comment arrive mon versement » (au lieu de « Comment je suis payé »). Crible « vous êtes / serez + participe » passé sur tout le texte visible.

## P1

7. État neutre : **appliquée.** `presenteeComme = neutre` (sélecteur « Présentée comme » dans la barre de maquette et état E-10 « neutre »). Mention neutre d'exemple « Équipe Axion-IA.com » : **à décider par Will.** Les couleurs neutres du code ne sont pas redessinées : le code rend `null` pour le neutre (`palette.ts`), la maquette garde la palette de base.
8. E-10, accord : **appliquée.** Trois choix Elle / Lui / Neutre qui écrivent la même valeur pour la carte, la page web, la signature et les visuels ; mention « Utilisé partout : carte, page web, visuels ». L'accord ne dépend plus du prénom : il est porté par `data-accord` (f, m, n), seuls les noms d'exemple (Camille, Hugo) restent liés au cas d'exemple.
9. E-15, Ma TVA : **appliquée.** Une seule fois, après Mon compte bancaire.
10. E-15, adresse technique : **appliquée.** Retirée de l'écran ; en note dans la SPEC (§ 14).
11. E-15, avenant : **appliquée.** « Avenant 2.8 » et bandeau « Texte d'exemple ». Le vrai texte vient de `ContratLisible` (non branché, hors maquette).
12. E-23, garantie : **non appliquée.** La nouvelle condition de la garantie « 10 000 € HT » doit d'abord être validée par Will, puis inscrite dans la charte (§ 17) et dans `journee-ia-commun.ts`. La maquette garde le texte actuel ; noté en SPEC § 9 et § 14.
13. E-16, longueur : **appliquée.** Mesure (mots visibles, hors replis fermés, onglets compris) : rempli 64, mois clos 50, temps fort 57, année 58, premier jour 60, escalier vide 55, escalier complet 59 (avant : 228 à 615 ; le comptage d'avant comptait aussi le contenu des replis imbriqués). Même tête de 3 lignes, tout le reste replié.
14. E-02, état rempli : **appliquée.** « Ce que rapporte une Journée IA », la prime du mois et « Présenter un contact » sont dans un seul repli ; 188 mots visibles dans l'état rempli (avant : 524 ; cible 250). Redite « Montants hors taxes (HT) » retirée.
15. `/avenant-page` : **appliquée.** Écran E-25 (lecture, 3 points, accepter, décliner, chargement, erreur), ouvert depuis Mon compte. Texte d'exemple ; les boutons sont à `a-creer` : je n'ai pas trouvé l'action dans le code.
16. E-21, règlements précédents : **appliquée.** État « liste » (titre, période, « Lire »), ouvert par le lien.
17. E-17, retrait : **appliquée.** « Retirer ma page web ? » (une phrase, « Retirer », « Annuler »), puis « Votre page est retirée ».
18. E-17, liaisons : **partielle.** E-17 : 23 boutons passent à `existe` avec `data-interrupteur="equipe.ma_page_v2"` (aperçu, validation de l'aperçu, corriger, retirer, étapes) ; `simuler-en-ligne` passe à `maquette`. E-20 : 10 boutons à `existe` (choisir une photo, enregistrer ; route `photo-espace`). **Non appliquée** pour le reste de E-20 (prendre, recadrer, retirer, revenir à la précédente : pas trouvé dans le code) et pour E-19 (309 boutons « propose » : non relus un par un).
19. E-03, graphiques au téléphone : **appliquée.** Texte SVG à 21 px de viewBox : au moins 18 px rendus à 360 et à 390 px (mesuré). Une capture à 360 px reste à regarder pour les collisions de libellés.

## P2

20. E-17, avatar « H » : **appliquée.** « CR » devant « Camille Roux ».
21. E-02, Premiers pas : **appliquée.** « Vous avez 120 jours à partir de cette date (ou de votre signature, si elle est plus tardive). »
22. E-05, « Pourquoi ce montant ? » : **appliquée.** Une explication en tête de liste ; le détail d'une ligne s'ouvre au clic sur son montant (bouton). Les blocs « Pourquoi ce montant ? » de la Prime du mois (dans les replis) sont gardés.
23. Pied de page v4.1 et SPEC : **appliquée.** Pied et titre en « v4.1 » ; la ligne « 14 px » de la section Limites est remplacée.
24. Points-virgules : **appliquée.** 19 remplacés par deux phrases ; 0 reste dans le texte visible.

## Commun (C)

- C1, contrôle au rendu : **partielle.** Contrôle navigateur passé à la main (script Playwright : tailles calculées SVG compris, débordement, barre du bas) à 360, 390 et 1280 px, résultats dans `CONTROLES.md`. Le contrôle intégré à la page (pied de page) reste celui du texte et de la feuille de style ; il n'est pas étendu au rendu.
- C2, jeu de données unique : **partielle.** `DONNEES-EXEMPLE.md` fixe les faits de Camille (7 ventes dont 6 trouvées par elle, pièce « Validée », attestation « déposée le 8 décembre, en vérification », texte de page web). L'espace est aligné ; la console doit l'être (autre branche, non modifiée ici). Pas de fichier unique lu par les deux maquettes.
- C3, charte d'abord : **non appliquée.** Décision de Will, puis charte, puis constantes.
- C4, règle du genre : **appliquée** pour l'espace (SPEC § 14, un exemple de chaque cas : elle, lui, neutre).

Fichiers : `espace.html`, `SPEC-CHANGEMENTS.md`, `DONNEES-EXEMPLE.md`, `CONTROLES.md`, `RESUME.md`.
