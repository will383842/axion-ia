BON AVEC RÉSERVES

# Relecture #4090 — « relances entreprise : seulement après une tentative d'appel »

Tête relue : `5ec1ee6e3e60ccea0b94a64c9c3df0da44db3c61` (base `6776e5f15`). Relecteur : Sonnet. Aucune PR modifiée.

## Ce qui a été vérifié, et comment

Postgres 16 jetable (schéma Prisma réel, seule la colonne `vector` remplacée par `text`), vrai client Prisma, vrai `passerRelancesDemandesPages` ; seuls `enqueueEmail`, l'interrupteur, `estOpposee` et `ouvrirFenetresPages` sont simulés. Banc : `preuve-pg-4090.spec.ts.txt` (même dossier).

Jeu : 630 demandes, 330 avec **le même instant** (saisi à la microseconde `.123456`), le reste étalé ; mélange « appelée », « jamais appelée », « close ».

| Contrôle                                        | Résultat           | Preuve                                                                                                                |
| ----------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Pagination `(creeAt, id)` sans oubli ni doublon | **OK**             | 260 appelées attendues = 260 `enqueue` (260 `jobId` uniques) ; 185 closes = 185 arrêts ; 185 jamais appelées intactes |
| Absence de double envoi                         | **OK**             | 2ᵉ passage une heure après : 0 envoi, 0 arrêt                                                                         |
| Dates à la microseconde                         | **OK, sans objet** | colonne `Timestamptz(3)` : `.123456` est stocké `.123000` ; le aller-retour `Date` JS est exact                       |
| Écart j2 → j7                                   | **OK**             | test « appel tardif » de la PR ; la mutation M3 (écart retiré) le fait échouer                                        |
| tsc                                             | **OK**             | `tsc --noEmit` complet, sortie 0                                                                                      |
| eslint (relances.ts + spec)                     | **OK**             | aucune sortie                                                                                                         |
| vitest `relances.spec.ts`                       | **OK**             | 27 / 27                                                                                                               |

## Mutations (puis remise : `git status` propre après chaque)

| #   | Mutation                                                    | PR : `relances.spec.ts` (27) | Banc Postgres                            |
| --- | ----------------------------------------------------------- | ---------------------------- | ---------------------------------------- |
| M1  | retrait de la branche `{creeAt = dernier, id > dernier.id}` | **survit (27 verts)**        | tué                                      |
| M2  | retrait de « pas d'appel → pas de relance »                 | tué (3 tests)                | tué                                      |
| M3  | retrait de l'écart j2→j7                                    | tué                          | tué                                      |
| M4  | `creeAt: {gte}` au lieu de `{gt}`                           | **survit (27 verts)**        | tué : **boucle infinie** (timeout 120 s) |
| M5  | une seule page                                              | tué                          | —                                        |
| M6  | tri sans `id`                                               | **survit (27 verts)**        | tué                                      |

## Constats (du plus grave au moins grave)

**R1 — Réserve, tests : le tie-break de pagination n'est protégé par aucun test de la PR.** Le faux `findMany` du spec trie en mémoire ; M1, M4 et M6 passent donc vert. La seule garde réelle est le banc Postgres ci-joint. M4 est le pire cas : une régression de `gt` en `gte` rend une **boucle sans fin** dans le worker, sans erreur. Proposition : un test d'intégration sur base réelle avec des lignes au même `creeAt`, et/ou un plafond de pages dans la boucle `for (;;)`.

**R2 — Réserve, comportement : plus aucun plafond par passage.** Avant : une page de 200 lignes par passage (mesuré sur `main` avec le même jeu : 200 lignes lues, 133 envois + 67 arrêts, puis stop). Après : le passage va « jusqu'à épuisement » (mesuré : 260 envois en un seul passage, `LOT` = 200 ne plafonne que la page). Au **premier passage** après l'allumage, ou après un long arrêt, toutes les demandes déjà appelées dont le j2 est échu partent **ensemble**, de manière sérielle (un `estOpposee` + un `enqueueEmail` par ligne, sans pause). Pas de double envoi, mais c'est la « vague » que la PR dit éviter. Proposition : plafonner les **envois** par passage (le reste attend le suivant, il n'y a rien à perdre : marqueur non posé), ou le consigner comme voulu.

**R3 — Note, sens du j2.** Le j2 se compte depuis la réception, pas depuis l'appel : une demande reçue il y a trois semaines et appelée hier reçoit son j2 au passage suivant (puis le j7 cinq jours ouvrés plus tard, grâce à la correction). C'est cohérent avec le titre de la PR ; à confirmer que c'est voulu.

**R4 — Note, effet de bord bénin.** Une ligne dont `relance1At` a été posée avant la PR voit son j7 repoussé de 0 à ~1 jour ouvré (nouvelle condition `relance1At + 5 j.o.`). Aucun envoi perdu.

Aucun défaut bloquant : la logique de pagination est juste sur base réelle. Les deux réserves (R1, R2) méritent d'être traitées ou assumées avant le passage en « prête ».
