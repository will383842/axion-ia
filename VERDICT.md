e702ffad8911dd40129206bc48eecaf0a8b47ac7 BON
# relecture #4100, delta f9561616..e702ffad (hors main)

Seul commit propre à la branche : 0983b17e34 (le reste est le report de main). Contrôle par lecture du diff ; tests non joués (pas de dépendances installées dans cette routine).

## Réserve « la suite n'est jamais avant le fait » : LEVÉE

- appel-actions.ts:177-179 : `suiteAt` = le plus tardif de midi (Paris) le jour prévu et de `faitAt`. Fait le 15/01 à 15:00, date prévue le 15/01 → `suiteAt` = 14:00Z = `faitAt`, plus jamais 11:00Z.
- Le contrôle de jour (`jour < jour du fait`, l. 193-197) reste en place : une date d'un jour passé est toujours refusée.
- `faitAt` nul : `midi && faitAt` protège ; la saisie est de toute façon refusée (`!faitAt`, l. 184).
- Test ajouté (appel-actions.spec.ts, « date prévue le jour même… ») : cas 15:00 → `suiteAt` = `faitAt`, cas 09:00 → midi, et `suiteAt >= faitAt`.

## Autres points du verdict précédent

- Réserve 2 (test du `where`) : levée. Le mock garde l'argument, un test exige `where = { id, apporteurId: "app1" }` malgré un `apporteurId: "pirate"` dans le formulaire.
- Réserve 3 (pas de message visible quand le lien est invalide) : non traitée, voulue et documentée au verdict précédent.
- Bonus du commit : à l'état « contact », sans fin de réservation lisible, les coordonnées sont masquées (appel-vue.ts:180-181), avec test C5 bis. Sens sûr, cohérent.

## Constats

Aucun nouveau. Remarque faible : le correctif n'ajoute pas de test de la limite exacte `midi == faitAt` (fait à 12:00 pile, date du jour) ; le code donne `suiteAt = midi`, égal à `faitAt`, donc accepté ; sans risque.
