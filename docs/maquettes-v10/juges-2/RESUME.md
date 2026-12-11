# Résumé du second jury : maquettes v10 (espace et console), après corrections

1. Jugés en lecture seule : `espace.html` (`dc/v10-maquette-espace`, `01b91eb52`) et `console.html`
   (`dc/v10-maquette-console`, `4bd115fc0`). Les `CONTROLES.md` et `RESUME.md` des auteurs n'ont pas servi de
   preuve : chaque contrôle a été refait.
2. Méthode : contrôles par script sur le HTML, puis rendu Chrome de **tous les écrans dans tous leurs états**, à
   390 px et à 1280 px (418 rendus pour l'espace, 188 pour la console) : tailles calculées (SVG compris), cibles,
   mots visibles, débordements ; captures lues pour les écrans clés.
3. **Espace : 8,1 / 10** (premier jury : 7,1). **Console : 7,5 / 10** (premier jury : 6,5). Huit juges.
   **Aucun écran à 9 de moyenne. Verdict pour les deux : à corriger.**
4. Contrôles obligatoires : **tous à 0** dans les deux maquettes (« Ma page » sans « web », « indépendant »,
   « Grenoble », « YouTube », « 250 salari », « ! », autres mots interdits, « Axion-IA » sans « .com ») ; 0
   déclaration de police sous 18 px (espace) et sous 15 px (console).
5. Mais le **rendu** montre ce que le grep ne voit pas : barre du bas de l'espace **illisible au téléphone**
   (« Entreprises » et « Commissions » se chevauchent) ; date de réservation qui **déborde** de sa carte à 360 px et
   se répète deux fois (avec « Réservée » sur des entreprises « Protégées ») ; textes de graphiques à 17,4 px (espace)
   et 14,5 px (console) au téléphone ; tableau de Commissions **coupé** à 1280 px dans la console.
6. Corrections du premier jury : la plupart faites et vérifiées. **Non faites ou partielles** : Rendez-vous
   (« Voir l'entreprise » sur la seule ligne annulée, contrairement au RESUME des auteurs), Bras droit IA (« Texte de
   Will à fournir » affiché à l'apporteur), Prime du mois hors état rempli (jusqu'à 615 mots), écrans « Existant »
   de la console non dessinés, Pilotage (~1 590 mots), données de Camille encore différentes entre espace et
   console (vigilance, nombre de ventes, texte de la page), jeu de données unique.
7. Juge Homme/Femme : accords au masculin pour Camille (« prêt », « trouvé », « déconnecté », « payé » ; console :
   « Actif », « par lui ») ; **aucun état neutre** alors que le code connaît `presenteeComme: "neutre"` ; accord de
   la carte choisi sur la carte au lieu de `presenteeComme`.
8. Juge Modernité et front/back : écrans modernes et soignés à 1280 px. Liaisons des boutons : Ma page web marquée
   0 % « existe » alors que le code l'a (v2 éteinte) ; Retours de la console à 2 %. Fonctions du code sans écran :
   `/avenant-page`, liste des règlements, Kbis, retrait du réseau, invitation groupée, 18 modèles d'e-mails.
9. Hors maquette : la nouvelle offre Journée IA n'est ni dans la charte ni dans `main` ; à décider par Will et à
   écrire d'abord dans la charte.
10. `CORRECTIONS.md` : 24 corrections pour l'espace (6 P0), 15 pour la console (3 P0), 4 communes. Fichiers :
    `JUGEMENT-ESPACE.md`, `JUGEMENT-CONSOLE.md`, `CORRECTIONS.md`, `RESUME.md`. Rien d'autre n'est touché ;
    `pnpm-lock.yaml` inchangé (branche partie de `main`) ; ni build ni test ; pas de PR.
