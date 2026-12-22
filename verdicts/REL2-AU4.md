BON

Relecture finale AU4 : PR n° 4530, commit 6d778d15, contre `origin/main` (45332d5d). Points 1 à 6 corrigés, aucun bloquant.

1. **Destinataire** : question et décision seulement si `auteur = apporteur` ; plus de repli sur l'apporteur de la demande.
2. **Interrupteur** : lu avant toute mise en file, puis relu en base, sans cache, au départ pour les trois e-mails, y compris après la corbeille. Éteint ou absent = rien ne part ; base muette = erreur et réessai. Opposition et apporteur actif relus aussi.
3. **Double rappel** : journal puis corbeille consultés avant l'envoi, quel que soit le statut de la ligne garée (refusée comprise) ; doute = rien ne part. Décision : une seule clôture possible par ligne, donc un seul envoi.
4. **Branchements** : retirer l'appel à la clôture ou dans le worker fait rougir les tests.
5. **`controleAt`** : un examen ouvert (« doute ») n'est plus « tranchée ».
6. **Limite d'offres** : filtre sur les apporteurs qui ont coché le rappel, puis pages de 50 (1 000 offres au plus par passage).

**Régression** : aucune trouvée. Ni migration, ni forme de tâche changée. Fusion d'essai avec `main` : sans conflit.

**Tests joués** : 13 mutations, toutes rouges. Vitest sur la PR : `apporteurs-reseau` (569 fichiers), `server/email` et `queue/workers` (179), `equipe/demandes` et voisins (115), 0 échec. Sur la fusion d'essai : 21 fichiers ciblés verts, `tsc` 0 erreur. ESLint et Prettier propres. Non joués : build, vraie base, E2E ; la PR est en brouillon, la CI complète reste à passer.

**Restes non bloquants** : décision non envoyée (`indisponible`) sans trace propre ni rejeu, à traiter avant l'allumage ; commentaires « DORMANTS » périmés (`demande-appel.tsx:1`, `templates/index.tsx:936`, `relecture-au-depart.ts:700` et `:972`, `queue/types.ts:239`) ; « maintenir » avec réservation = deux e-mails de suite, à valider.
**Allumage** : seulement une fois le worker à jour, car l'ancien ne relit pas l'interrupteur.
