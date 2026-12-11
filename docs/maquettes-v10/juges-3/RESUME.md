# Résumé du troisième jury : maquettes v10 (espace et console)

1. Jugés en lecture seule : `espace.html` (`dc/v10-maquette-espace`, `c8cdf363b`, v4.1) et `console.html`
   (`dc/v10-maquette-console`, `fd5455411`), contre le jury 2 (`dc/v10-juges-2`, `a4a0cb673`), l'inventaire
   (`dc/v10-audit-inventaire`, `b2e71c6c1`) et la charte de `main`. Les `CONTROLES.md` des auteurs n'ont pas servi
   de preuve : tout a été remesuré.
2. Méthode : rendu Chrome sans interface de **tous les écrans dans tous leurs états** : espace 218 états à 360, 390,
   640 et 1280 px (872 rendus), console 94 états à 360, 390 et 1280 px (282 rendus). Mesures : taille calculée de
   chaque texte (SVG compris), débordements, chevauchements, cibles, mots visibles ; captures lues.
3. **Espace : 8,2 / 10. Console : 8,0 / 10. Personas : 6,8 / 10.** Aucun écran n'a 9 sur les dix critères.
   **Verdict pour les deux : à corriger.**
4. Contrôles obligatoires : 0 texte sous 18 px (espace) et sous 15 px (console) au rendu, SVG compris ; 0
   « indépendant », « Grenoble », « YouTube », « 250 salari », « reprise », « prorata », « Google Business »,
   « Axion-IA » sans « .com », « ! ». **1 « Ma page » sans « web »** (« Corriger ma page », que le contrôle des
   auteurs, sensible à la casse, ne voit pas). 0 défilement horizontal à 360 px dans l'espace ; 13 px sur la fiche
   apporteur de la console.
5. Jury 2 : espace 18 corrections sur 24 faites entièrement (barre du bas au téléphone, dates, Rendez-vous, accords,
   Prime du mois et Accueil raccourcis, E-25 `/avenant-page`, liste des règlements, retrait de page) ; console :
   genre, `presenteeComme`, fin de contrat, invitation groupée, Commissions à 1280 px faits. **Non faits** : jeu de
   données unique, garantie et Bras droit IA (attendent Will), captures des écrans existants, liaisons par lot.
6. **Régression nouvelle (P0)** : sur ordinateur, la barre du bas du téléphone s'affiche en plus du panneau latéral,
   sur chaque écran de l'espace (une règle `display:flex` annule la requête de conteneur). La maquette validée
   n'avait pas ce défaut.
7. **Exigences de la consigne non tenues (P0)** : l'ordre « Bien démarrer » (page web, carte Vistaprint, Facebook
   pro, supports, entreprise) n'est ni à l'Accueil ni dans le parcours ; **Vistaprint : 0 mention** ; **aucune
   affiche** dans Mes supports alors que le code a l'affiche Journée IA. Les personas échouent tous sur ces deux
   missions.
8. Autres P0 : « Mon activité en bref » dont les libellés se touchent ; « (formule à valider par Will) » à l'écran ;
   aperçu de Ma page web de Hugo au nom de « Camille Roux · Collaborateur » ; attestation de vigilance « En
   vérification » (espace) contre « À fournir » (console).
9. Console, méthode 3 : challenges vérifiables (récapitulatif, « Voir comme l'apporteur », aperçu de l'e-mail,
   états), documents classés, « Virement fait » gardé, pages web validées après aperçu, « À appeler » : présents.
   Manquent : contrôles automatiques avant validation d'un challenge, écran des « interdits » (à préciser par
   Will) ; Pilotage (389 mots) et Challenges (502 mots) encore longs.
10. Fichiers : `JUGEMENT-ESPACE.md`, `JUGEMENT-CONSOLE.md`, `PERSONAS.md`, `CORRECTIONS.md` (espace 8 P0, 11 P1,
    5 P2 ; console 2 P0, 8 P1, 4 P2 ; 3 communes), `RESUME.md`. Rien d'autre n'est touché ; branche partie de
    `main` (`bd41aa96a`), `pnpm-lock.yaml` inchangé ; ni build ni test ; pas de PR.
