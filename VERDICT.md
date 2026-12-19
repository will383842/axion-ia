3af4f0215cef7ebf899f1d53eaa09581f44d86b6 À CORRIGER

# PR 4111 — attribution forcée : dernières corrections (relecture argent et données)

- Relu : le commit de correction `6e4d6e46..3af4f021` seulement (5 fichiers). PR non modifiée.
- Tests : `affectation-forcee`, `actions-affectation-forcee`, fiche admin (dont `affecter-de-force-confirmation`) 293/293 verts.
- Mutations (4/4 tuées) : `lireReservations` sans `tx` ; confirmation même entreprise ignorée ; motif à 1 caractère ; « déjà fait » sans regarder l'état de la présentation.

## Points vérifiés (les réserves R2 à R5 du verdict précédent sont levées)

- `lireReservations(..., tx)` (`affectation-forcee.ts:320-323`) : lecture dans l'instantané de la transaction. OK.
- Repli « table absente » retiré dans la transaction (`:147-159`, `:195-213`) : une erreur annule tout, rien d'écrit. OK.
- Journal écrit dans la transaction (`:465-480`), code seul, jamais le motif ni un nom. OK.
- « Déjà fait » seulement si la présentation vit encore (`:283-295`) ; sinon nouvelle présentation, aucune contrainte unique en conflit (`presentationId` seul unique). OK.
- `sirenNormalise(d.siren) || sirenNormalise(d.siret)` (`:377`). OK.
- Motif d'au moins 15 caractères après `trim()` (`:218-220`), contrôlé dans le cœur. OK.
- Confirmation : refus codé sans écriture tant que la case n'est pas cochée (`:411-412`) ; dans l'écran, remise à zéro à chaque réponse, changement de collaborateur ou de SIRET (`AffecterDeForce.tsx:56-60, 81, 105`). OK.
- Client déjà suivi par un autre : refus avant la question de confirmation (`:334-341`), aucune case ne le lève. OK.

## Constats

### C1 — bloquant, toujours ouvert : aucun garde-fou côté commissions pour l'entreprise de l'apporteur

- Le commit retire la phrase fausse de l'en-tête (`:20-21`) mais ne pose pas le garde-fou demandé (C1 du verdict `verdict/4111-opus`) : `passage-quotidien.ts` ne compare toujours pas le SIREN client à celui de l'apporteur.
- Scénario : attribution confirmée « même entreprise », puis commande payée par cette entreprise : ligne de commission calculée sans revue humaine.
- Correctif : celui du verdict précédent (ligne « à qualifier » ou à zéro avec motif + alerte interne, et test), ou case de confirmation hors service jusque-là.

### R1 — mineure : aucun test « suivi par un autre + case cochée »

- L'ordre du code protège (`:334` avant `:411`), mais rien ne le verrouille. Ajouter un test : `confirmeMemeEntreprise: true` + occupant → même refus, aucune écriture.

### R2 — nit : `findFirst` sans `orderBy` (`:278-281`)

- Plusieurs attributions passées pour une même demande : la ligne lue est arbitraire ; au pire un refus « déjà suivie » au lieu de « déjà fait ». Sans écriture. Ajouter `orderBy: { creeAt: "desc" }`.
