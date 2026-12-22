# Verdict LOCAL-1L

Code poussé sur `claude/local-socle` (commit 6b2f0a380), fichier `controle.ts` du contenu local et son spec.

## Fait
- `motifListeBlanche` reçoit aussi la phrase entière (découpe sur `. ; ! ? \n`, sans couper « 1.280.000 »), nom et code du département retirés. Sur elle : échelles, variations, unités, communes, marqueurs de sous-ensemble (ajout de « soit » et « prefecture »).
- Les autres propositions de la phrase doivent être faites de morceaux permis, sinon `chiffre_tournure_non_reconnue`.
- `morceauxPermis` : entre parenthèses, seulement `ctx.code` (insensible à la casse). « (2a) » est maintenant reconnu comme code par `nombresDe`.
- 16 refus attendus de la consigne + 2 acceptés (« en 2021 », « au 1er janvier 2021 ») + cas 2A/2B, tous au vert.

## Tests réels
`npx vitest run src/server/equipe/fiche-departement` : 282 verts (263 avant). Types OK (hook pre-commit).

## Incertain
- Écart à la consigne point 2, assumé : sont aussi permises comme « autres propositions » une série (« 11 400 en 2022 ») et la clause complète d'un autre indicateur (« 95 000 entreprises »). Sans cela, deux tests existants légitimes devenaient rouges (série ; deux indicateurs dans une phrase).
- Point 3, lecture retenue : « plus n'importe quel \d{1,3} » compris comme « et non ». « (69) » est refusé, comme l'exige le test.
- Tests existants modifiés (justifiés) : « dont 95 000 entreprises » (1H) et « ce qui me semble sa croissance » (point 14) sont désormais refusés, par le marqueur « dont » et par la phrase non reconnue ; assertions inversées, la civilité n'est toujours pas en cause.
