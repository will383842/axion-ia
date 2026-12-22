BON

Relecture finale argent, PR #4531, commit 482888a7 contre `origin/main`. Aucun bloquant.

- **Bloquant de REL2 : corrigé.** Tirage indépendant de 300 000 devis (1 à 8 lignes ; toutes activités ; remises, prix au-dessus du public, lignes offertes, récurrentes, sans durée, sans prix public, fractionnaires, négatives, Journée IA ; un ou plusieurs paliers), comparé à `calculerCommissionSelonGrille` sous les deux grilles. Environ 101 000 devis portent un montant : **0 hors de la borne documentée**, écart maximal 2 centimes.
- **Témoin** : le même tirage sur le commit précédent (a57f2ef8, 20 000 devis) sort de la borne 874 fois sur les formations remisées, et aussi sur les lignes négatives. Le tirage voit donc bien le défaut.
- **Paliers de formation mêlés** : comparés palier par palier, seule référence possible. C'est écrit dans l'en-tête.
- **Prestations qui dépendent du contrat** : individuel, site web, Journée IA, activité absente, toujours « à qualifier », sans montant. Formation longue : pareil, sauf ligne offerte ou de quelques centimes, « calculée » à zéro comme dans le moteur. Conforme à la décision du 22/12.
- **Ligne négative, tout le devis à qualifier : acceptable.** La saisie classique et les formules refusent déjà un prix négatif ; le cas ne peut venir que d'une donnée ancienne ou écrite à la main. Bloquer la seule ligne ferait transmettre trop aux autres.
- **Régression : aucune vue.** Le moteur (`regles.ts`) n'est pas modifié ; fusion avec `origin/main` sans conflit.
- **Canal Partners : éteint.** Le drapeau n'est pas touché par la PR, vaut `false` dans l'exemple, et le test vérifie ni lecture, ni file, ni réseau. En production, dernier relevé disponible (11/12) : drapeau absent, donc éteint ; non relu depuis.
- **`lever-suspension-prime-a-reprendre.spec.ts` : pas dû à la PR.** Même échec sur `origin/main` (35831f6c) avec le délai local de 5 s. Lancé seul avec un délai plus long, il passe en 9,4 s ; les journaux montrent des connexions Redis refusées (cause probable, non prouvée). Vert avec 20 s, le délai de la CI.

**À régler avant l'ouverture du canal, sans bloquer la fusion** : `GRILLE_VERSION` ne couvre pas les règles du moteur ; l'événement d'un devis à ligne négative reste hors contrat v3 (HT de ligne minimum 0).

**Tests** : partners et partners-sync 23 fichiers, 410 verts ; apporteurs-reseau en entier 569 fichiers, 7 385 verts, 3 sautés, 6 « todo » (délai de 20 s, comme en CI) ; `partners:inertie` et `partners:cliquet-ecrivains` OK ; types des fichiers de la PR et de leurs dépendances OK.
**Non vérifié** : `tsc` complet (mémoire insuffisante), intégration Postgres, E2E, CI (annulée, PR en brouillon) : à attendre verte avant de fusionner.
