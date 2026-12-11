# RESUME — maquette espace v4.1 (corrections du jury, section A de CORRECTIONS.md)

Légende : **appliquée**, **partielle**, **non appliquée** (avec la raison). Contrôles par script : voir `CONTROLES.md` (tout à 0).

## P0

1. Tailles : **appliquée.** Toute déclaration sous 18 px passe à 18 px (feuille, styles en ligne, rail, barre du haut, barre du bas, erreurs, pastilles). Aucune exception. Contrôle en pied de page. Risque : libellés de la barre du bas serrés à 360 px.
2. E-17, 3 états : **appliquée.** « Une modification est demandée », « Une nouvelle photo est demandée », « Votre page n'a pas été retenue », chacun avec motif et bouton (Corriger ma page, Changer ma photo, Nous écrire). Ajoutés à la liste des états.
3. E-15, compte bancaire : **appliquée.** Formulaire (IBAN, titulaire, justificatif), « Regardez vos e-mails », page de confirmation en trois cas (confirmée, lien expiré, demande bloquée).
4. E-15, avenant : **appliquée.** « Lire l'avenant » ouvre un écran de lecture (texte, PDF, 3 points) ; « Accepter » et « Décliner » seulement en bas de ce texte. Texte d'exemple, à remplacer par le vrai.
5. E-02, tuiles de prime : **appliquée.** Décembre : 700 € pour 6 Journées ; la grille de janvier est dans « Cas particuliers » de E-16.

## P1

6. Accueil, premier jour : **appliquée.** Un seul parcours (3 étapes) ; la carte Bien démarrer est retirée de cet état ; « Ce que rapporte une Journée IA » est replié.
7. Formule codée : **partielle.** « En décembre : 150 € dès 2 Journées, 700 € dès 6, 2 000 € dès 10. » partout ; la ligne de janvier n'est que dans le repli « Cas particuliers » de E-16, pas dans chaque repli de l'accueil et de E-05.
8. « Ce qui compte » : **appliquée.** Nouvelle formule et « Nous vous versons une prime quand le client a payé. »
9. E-16, longueur : **partielle.** Trois lignes en tête (avancement, palier suivant, versement) ; règles, cas particuliers, avancement détaillé, paliers et règlements sont dans des replis. Les 150 mots visibles n'ont pas été comptés ; l'état « rempli » a la tête de 3 lignes, les autres états ont seulement les replis. Pas de repli « Exemples » séparé : les exemples sont dans « Les règles ».
10. E-23, garantie : **appliquée.** Condition et « sur demande écrite » sous la promesse. **À faire valider par Will** (nouvelle garantie).
11. E-23, Bras droit IA : **non appliquée.** Le texte doit venir de Will, rien n'est inventé ; une ligne « Texte de Will à fournir » marque la place.
12. E-23, source unique : **appliquée dans la SPEC** (voir SPEC-CHANGEMENTS.md § 9).
13. E-24 : **partielle.** « Voir l'entreprise » sur chaque ligne ; état « Annulé » ajouté (existe dans le code : `CalendlyEventStatus.canceled`). « À replanifier » n'existe pas dans le code lu (`scheduled`, `canceled`, `completed`, `no_show`) : non dessiné. Le lien exact entre ces états et les rendez-vous de l'apporteur n'a pas été vérifié.
14. E-15, régime de TVA : **appliquée.** Carte « Ma TVA » (non assujetti) avec « Demander un changement » ; E-05b dit que l'autofacture ne porte pas de TVA.
15. « Ma page web » : **appliquée.** Libellés de Mon compte et de Ma photo corrigés ; plus de « page publique ».
16. Compteurs : **appliquée.** « Bien démarrer : en cours / terminé » ; plus de « N sur 9 » visible. Le rond de progression ne porte plus de chiffre.
17. Délais : **appliquée.** « Réservée jusqu'au 1ᵉʳ février 2027 » (les 47 occurrences, dates calculées depuis le 9 décembre 2026).
18. E-22, message : **appliquée.**
19. Accessibilité : **appliquée.** Lien « Aller au contenu » en premier ; `min-height` à 44 px au moins. Les icônes décoratives de 24 à 40 px ne sont pas des cibles.
20. E-21 : **appliquée.** Lien « Règlements précédents » (ouvre une infobulle de maquette) ; « Version 1 du 18 décembre 2026, texte figé ».

## P2

21. Note du cadre : **appliquée.**
22. Dimensions : **appliquée.** Retirées sous les visuels ; gardées dans l'infobulle et le texte d'accessibilité. « Marge de coupe incluse ».
23. Carte, impression : **appliquée.** Lien « Guide d'impression », « marge de coupe incluse » ; le guide était déjà replié.
24. Message à copier : **appliquée.** « Collaboratrice Axion-IA.com ».
25. Autofacture : **appliquée.**
26. SIREN : **partielle.** Retiré de la carte où il apparaissait ; la maquette n'a pas de détail replié où le remettre.
27. Me former : **appliquée.** « Nos couleurs et notre logo ».
28. Google Business : **appliquée dans la SPEC** (§ 10). La décision de Will y est citée comme donnée par la consigne de la v4.0.
29. `/outils` : **appliquée dans la SPEC** (§ 11).
30. `/demande-contrat/[fiche]/[signature]` : **appliquée dans la SPEC** (§ 12) : déclarée hors périmètre, avec la raison.

## Commun (C)

- C1, contrôle par script en pied : **appliquée** (pied de page + `CONTROLES.md`).
- C2, jeu de données unique : **non appliquée.** Il touche la console et un fichier partagé ; hors de cette maquette.

Fichiers : `espace.html`, `journee-ia.html` (renvoi), `SPEC-CHANGEMENTS.md`, `CONTROLES.md`, `RESUME.md`.
