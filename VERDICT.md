BON AVEC RÉSERVES

# Verdict #4094 (relecture bis)

Tête relue : 350388c0f413a3e6a7a6f061f5573c0ace651921. Delta relu depuis a94de863 : 7 fichiers du dossier `src/app/apporteur/dossier/[id]/[jeton]/demandes/appel` (`CarteAppel.tsx`, `appel-vue.ts`, `textes-appel.ts`, `FeuilleContact.tsx`, `champs-appel.tsx`, deux fichiers de test).

## Constats

Tests du dossier : 3 fichiers, 110 tests verts. ESLint du dossier : propre. Chaque point a été éprouvé par une mutation du code, remise en état ensuite.

- **C1, composant `Echeance` branché** : `CarteAppel.tsx` enveloppe délai, coordonnées, bouton principal et liens dans `<Echeance>` pour offre, pris et essai ; rien aux états fermés. Mutation (balise remplacée par un `div`) : 4 tests rougissent.
- **C2, tout refus visible** : `bandeauResultat` rend `precis() ?? reserve()` ; le repli prend le texte de l'état fermé, sinon « Cela n'a pas été enregistré ». Le test parcourt les 10 états × tous les codes de refus. Mutation (repli retiré) : 2 tests rougissent.
- **C3, `lienEcrire` obligatoire** : prop typée `string` sans défaut ; vide, la phrase « Écrivez-nous » n'est pas affichée ; renseigné, c'est un lien `min-h-[48px]`. Tests présents.
- **C4, hauteur 48 px** : le test balaie tous les `a`, `button`, `summary` et `label` de la carte (10 états) et des trois feuilles (plus de 40 éléments). Mutation (un `min-h-[48px]` retiré) : 2 tests rougissent.
- **C5, coordonnées masquées** : `appel-vue.ts` met `coordonnees: null` dès `maintenant >= reserveeJusqua`, à l'instant près. Mutation : le test C5 rougit. Les cas 1 ms avant, pile, 1 ms après et 1 h après sont couverts, pour `reservee` et `fiche_a_completer`.
- **Un seul bouton principal** : la carte ne place que `gestePrendre` ou `gesteContact` ; essai et message sont des liens de 48 px. Test dédié avec les trois feuilles.
- **Carte non branchée** : aucune référence à `CarteAppel` hors du dossier `appel`.
- **Textes** : phrases courtes et simples (« C'est à vous. Appelez le client. », « Mauvais numéro », « Je confirme que j'ai bien parlé à ce client. »). Aucun défaut relevé.

## Réserves (sans blocage, la carte n'est pas branchée)

1. `appel-vue.ts` (case `contact`, ligne `reservationFinie`) : le masquage ne joue que si `reserveeJusqua` est une date valide. Un contact dont `reserveeJusqua` est `null` (type `Date | null`, `contrat-appel.ts:49`), ou une suite `reservee` sans date valide, garde ses coordonnées affichées sans limite. Correction : masquer aussi quand la suite n'est pas `reservee` avec une date future, ou documenter que `reserveeJusqua` est toujours posé à l'état contact. À trancher avant le branchement.
2. `carte-appel.spec.tsx`, tests C1 et C3 : une partie des preuves lit le texte source (`finMs={appel.fin.getTime()}`, `lienEcrire: string;`). Le rendu est aussi vérifié, donc rien ne passe à vide, mais ces expressions cassent au moindre reformatage. Préférer le rendu seul.
