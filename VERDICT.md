# Relecture PR #4139 — `claude/appel-echeance` (échéance des offres et options d'appel, régime appel_v4)

**VERDICT : BON AVEC RÉSERVES**

- Tête relue : `13a5975e73a4150bc7efdab6ce4957c618e8d9d9` (PR en brouillon, base `claude/lecteurs-regime-appel`).
- Périmètre : uniquement le commit `13a5975e73`, posé sur `42546e2657` (fusion de `claude/appel-fondations` 559f040e) :
  `echeance-appel.ts`, l'appel en tête de `passerReprise`, `HORS_REGIME_APPEL` dans les écrivains existants,
  `options.enregistreeAt`, et les tests. Ce qui vient de la base (lecteurs, masque, garde.ts) n'est pas relu.
- La PR n'a pas été modifiée.

Aucun défaut ne produit une écriture fausse aujourd'hui : toutes les écritures sont filtrées sur `regime = 'appel_v4'`, et
aucune ligne de ce régime n'existe tant que les gestes (`claude/appel-gestes`) ne sont pas branchés. Les réserves
portent sur le coût de la réparation à l'état stable, l'absence d'interrupteur, l'observabilité et quatre trous de tests
révélés par les mutations.

## Ce qui a été joué

| Contrôle                                                                                                                                                                                                 | Résultat                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `prisma generate` puis `tsc --noEmit` (13 Go)                                                                                                                                                            | **0 erreur**                                              |
| Vitest unitaires : `src/server/equipe/demandes`, `src/features/apporteurs-reseau`, `src/server/queue/workers`, `actions/equipe/demandes.spec`                                                            | **674 fichiers, 8 353 tests verts** (3 sautés, 7 à faire) |
| `tests/integration/apporteurs/echeance-appel-postgres.spec.ts` sur **Postgres 16 réel + pgvector**, toutes migrations appliquées (`prisma migrate deploy`, jusqu'à `20261218100000_demandes_appel_reel`) | **12/12 verts**                                           |
| Mutations (11 jouées sur la spec Postgres)                                                                                                                                                               | **7 tuées, 4 survivantes utiles** (détail plus bas)       |

Remarque : pendant « deux passages simultanés », Postgres rend bien des `40001` (« write conflict ») que la relance
rejoue ; le test reste vert. Le mécanisme fonctionne, mais voir le constat F3 sur le commentaire.

## Points demandés — vérifiés

| Point                                                                               | Constat                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Serializable avec relance, heure relue DANS la fonction relancée                    | OK : `echeance-appel.ts:155-160` et `:262-265` (`dep.heure()` dans la fermeture passée à `avecRelanceSerialisation`). Pas couvert par un test (mutation M1).                                                                                                                   |
| Verrou de la demande en première requête                                            | OK : `verrouillerDemande(..., avecDemande: true)` en tête (`:158`, `:264`), même fonction et même ordre (SIREN triés puis demande) que `appel-gestes.ts` (`executer`, l. 221). `prendreEnCharge` ne prend que le verrou SIREN : ordre compatible, pas d'interblocage possible. |
| Toutes les lectures par `tx`                                                        | OK : `findUnique`, `priseEnChargeSociete.findFirst`, `teamMemberEvent.findFirst`, et `perimetreOccupe` / `priseEnChargeSocieteOccupe` reçoivent `tx`.                                                                                                                          |
| Aucun effet externe dans la transaction                                             | OK : la seule écriture hors demande dans la transaction est la trace du refus (base). Journal et trace de reprise après.                                                                                                                                                       |
| À l'heure exacte = échu                                                             | OK : `limite > maintenant → rien` (`:164`), donc `limite == maintenant` échoit ; cohérent avec `appel-gestes` (`<=` → `trop_tard`). Tué par M2.                                                                                                                                |
| Contact déclaré à temps contre échéance simultanée                                  | OK : même verrou, les deux relisent l'heure APRÈS le verrou, conditions symétriques (`appelContactId: null` + `rappelPersonneAt: null` ici, `appelJusquAt > maintenant` côté contact). Test « jamais les deux » vert (4 tours).                                                |
| `count` 1                                                                           | OK : `:182`.                                                                                                                                                                                                                                                                   |
| Un client repris n'a qu'UNE prise en charge                                         | OK : une prise en charge de la Société compte comme occupant (`priseEnChargeSocieteOccupe`), donc une 2ᵉ demande échue du même périmètre rend `occupee` et trace le refus. Deux passages simultanés : une seule (test vert).                                                   |
| Refus jamais perdu                                                                  | OK : trace écrite DANS la transaction (`:141-147`). Tué par M4.                                                                                                                                                                                                                |
| Réparation idempotente et bornée, ne recrée pas une prise en charge terminée exprès | OK sur le fond : fenêtre 60 j, lot 200, `findFirst` sans filtre `termineeAt` (une prise terminée est trouvée), aucune suppression ni réécriture de `enregistreeAt` dans le dépôt. Mais voir F1 (coût et famine).                                                               |
| Panne sur une ligne n'arrête ni les suivantes ni le passage existant                | OK dans `passerEcheancesAppel` (try par ligne, try global). Non testé (M11) ; et l'`import()` du worker est hors `try` (F4).                                                                                                                                                   |
| Lignes `garde_v3` et sans régime identiques                                         | OK : `HORS_REGIME_APPEL` = `regime IS NULL OR regime <> 'appel_v4'`, placé sous `AND` (pas de collision avec un `OR` existant ; aucun des `where` touchés n'a déjà de clé `AND`). Test « inchangées » vert.                                                                    |
| Interrupteurs éteints = aucune écriture                                             | Vrai aujourd'hui **par absence de lignes**, pas par un interrupteur : voir F2.                                                                                                                                                                                                 |
| Poids mémoire du worker                                                             | OK : import dynamique ; `prise-en-charge-societe` est déjà chargé par `garde.ts` dans le même passage ; lectures de 200 lignes à 7 colonnes. Coût CPU/base : voir F1.                                                                                                          |
| Doublon de code avec #4124                                                          | Mineur : F8.                                                                                                                                                                                                                                                                   |

## Constats, par gravité

### MOYEN

**F1 — `src/server/equipe/demandes/echeance-appel.ts:248-259` — la réparation relit à chaque passage TOUTES les demandes échues des 60 derniers jours, y compris celles déjà réparées.**
Le passage `demandes-reprise` tourne toutes les 5 min (`PATTERN_DEMANDES_REPRISE`). La lecture ne filtre ni sur
l'existence de la prise en charge ni sur la trace de refus : à l'état stable, chaque passage ouvre jusqu'à **200
transactions Serializable**, chacune avec un verrou advisory SIREN, pour constater qu'il n'y a rien à faire (≈ 57 000
transactions/jour au plafond). Ces verrous concurrencent les gestes `prise`/`contact` sur les mêmes SIREN, et le tout
passe AVANT la reprise historique. Deuxième effet : `orderBy repriseAt desc, take 200` — au-delà de 200 échues en 60
jours, les plus anciennes ne sont **jamais** réparées (famine).
_Correctif :_ pré-filtrer la lecture hors transaction par un `NOT EXISTS` (prise en charge `par_id = 'systeme'`,
même SIREN/SIRET, `enregistree_at = reprise_at`) et `NOT EXISTS` (événement `demande.prise_en_charge_refusee` portant
`demandeId`), via `$queryRaw`, en gardant la revérification sous verrou. Le lot ne contient alors que du travail réel,
et la famine disparaît. Ajouter un test : 2 lignes déjà réparées + 1 à réparer → une seule transaction ouverte.

**F2 — `echeance-appel.ts:197` et `apporteur-crons-worker.ts:471-472` — aucun interrupteur.**
L'échéance, la réparation et la **création de prises en charge de la Société** (acte contractuel, art. 3.5) tournent
sans condition. Aujourd'hui sans effet (aucune ligne appel_v4), mais le jour où les gestes seront allumés puis
éteints, l'extinction n'arrêtera pas les prises en charge automatiques. À trancher par Will :
(a) laisser l'échéance libre (elle libère l'index unique — c'est souhaitable) mais conditionner la prise en charge et la
réparation à l'interrupteur des gestes ; ou (b) documenter dans l'en-tête que le passage est volontairement hors
interrupteur. Dans les deux cas, l'écrire, car `fenetreRappel` et `gardeDemandes` gardent les passages voisins.

**F3 — Trous de tests révélés par les mutations** (`tests/integration/apporteurs/echeance-appel-postgres.spec.ts`).

- M1 (heure lue une fois AVANT la relance, réutilisée à chaque essai) : **survit**. Aucun test ne force une relance.
  _Correctif :_ `db` enveloppé qui lève un P2034 au premier `$transaction`, `heure` qui avance de L-1 à L+1 entre les
  deux appels → la reprise doit avoir lieu au 2ᵉ essai.
- M11 (une panne quelconque sur une ligne relancée hors de la boucle) : **survit**. _Correctif :_ 2 lignes échues,
  `priseEnCharge` qui lève sur la première seulement → la seconde est reprise, `reprises === 1`.
- M10 (`...HORS_REGIME_APPEL` retiré du `where` de l'écriture `inscrire` dans `reprise.ts:43`) : **survit** — seul le
  `findMany` le protège, et le test statique `echeance-appel-ecrivains.spec.ts` se contente d'une occurrence par
  fichier. _Correctif :_ exiger le motif dans chaque `updateMany` qui écrit `reprisePar` (compter les occurrences), ou
  un test Postgres qui appelle `inscrire` directement sur une ligne appel_v4.
- M3 (`appelContactId: null` retiré de la condition) : survit parce que le contact simulé du test pose aussi
  `rappelPersonneAt`. Garde redondante, comme dans le vrai geste ; à noter seulement.
- M7 (sans verrou) et M9 (sans Serializable), chacun seul : survivent, la mise à jour conditionnelle suffit à elle
  seule. Ce n'est pas un défaut : c'est une défense en profondeur. Informatif.

### FAIBLE

**F4 — `src/server/queue/workers/apporteur-crons-worker.ts:472` — `await (await import(...)).passerEcheancesAppel(...)` est hors `try`.**
`passerEcheancesAppel` ne lève pas, mais l'échec du chargement du module (fenêtre de mise en ligne, erreur de syntaxe)
interromprait `passerReprise` avant la garde, la reprise historique, les alertes et `noterReussite` : le passage
existant s'arrêterait. _Correctif :_ l'envelopper comme l'étape garde juste en dessous (`try` + `captureWorkerError`
avec `erreurNeutre(err, "demandes-appel")`), et journaliser `reprises`/`repares` s'ils sont non nuls.

**F5 — `echeance-appel.ts:225`, `:232`, `:298` — erreurs seulement en `console.error`, jamais vers Sentry.**
Une ligne qui échoue à chaque passage (et garde donc l'index pour toujours) serait invisible. _Correctif :_
`captureWorkerError` avec une erreur neutre (nom seulement), au moins pour l'échec global et la réparation.

**F6 — `echeance-appel.ts:157` — le commentaire « un instantané Serializable se fige à la première lecture » laisse
croire que le verrou évite le conflit.** L'instantané se prend au `SELECT pg_advisory_xact_lock` lui-même, avant
l'attente : la transaction qui attend voit l'état d'avant et perd en `40001` (observé dans le journal du test « deux
passages simultanés »). La correction tient grâce à la relance + l'écriture conditionnelle. _Correctif :_ reformuler le
commentaire (comme celui de `prendreEnCharge`, qui le dit justement).

**F7 — `echeance-appel.ts:291-292` — `repares` compte aussi un refus.** `prendreEnChargeEchue` ne rend rien ; un refus
tracé compte « réparé ». _Correctif :_ rendre `pec.ok` et ne compter que les créations.

### NIT

**F8 — Doublons avec #4124 / l'existant.** `codeAbsent` (`:74`) recouvre `tableAbsente`
(`reservation-presentation.ts:65`, P2021) et la variante P2021/P2022 de `cohortes-tache.ts:69` ; `nomErreur` (`:79`)
recouvre `nomErreurNeutre` (`nom-erreur-neutre.ts`), qui valide en plus la forme du nom. _Correctif :_ réutiliser
`nomErreurNeutre` ; factoriser un `schemaEnRetard(e)` P2021/P2022 dans `features/apporteurs-reseau`.

**F9 — `src/server/actions/equipe/demandes.ts:135-145` — sur une demande appel_v4, « Reprendre la main » rend
« Aucune fenêtre en cours pour cette demande. »** Le refus est voulu (sinon l'index resterait tenu), mais le message
est faux. _Correctif :_ message dédié, ou bouton masqué pour ce régime.

**F10 — `garde-repository.ts:179` — sur une ligne appel_v4, `changerEtatGarde` rend `concurrence`.** Motif trompeur
(un appelant pourrait réessayer). _Correctif :_ refuser en amont avec `transition_interdite` quand `regime = appel_v4`.

**F11 — `echeance-appel-ecrivains.spec.ts:18` — commentaire « ne réécrit plus `regime` » inexact** : `donneesPour`
(`garde-repository.ts:137`, `:144`) écrit toujours `regime: REGIME_GARDE` ; c'est le filtre qui empêche d'atteindre une
ligne appel_v4. Corriger le commentaire.

**F12 — `echeance-appel.ts:165-174` — la condition n'exige pas `rappelAxionAt: null`**, contrairement aux autres
écrivains : une demande appel_v4 déjà rappelée par Axion-IA.com est reprise avec le motif `appel_echu` et reçoit une
prise en charge de la Société. Probablement voulu (c'est bien la Société qui a le client) : à confirmer et l'écrire.

**F13 — `echeance-appel.ts:190-193` — la trace `demande.reprise` perdue en silence (`.catch(() => undefined)`)** n'est
jamais recréée par la réparation. Acceptable ; le dire dans l'en-tête.

## Mutations jouées (spec Postgres)

| #   | Mutation                                | Résultat                  |
| --- | --------------------------------------- | ------------------------- |
| M1  | heure lue avant la relance, réutilisée  | **survit** (F3)           |
| M2  | `>` → `>=` (heure exacte non échue)     | tuée                      |
| M3  | sans `appelContactId: null`             | survit (garde redondante) |
| M4  | refus non tracé                         | tuée                      |
| M5  | `appelEtat: 'echue'` non écrit          | tuée (6 tests)            |
| M6  | prise en charge datée de maintenant     | tuée (2 tests)            |
| M7  | sans verrou                             | survit (équivalente)      |
| M8  | réparation qui ignore le refus          | tuée                      |
| M9  | sans Serializable                       | survit (équivalente)      |
| M10 | `HORS_REGIME_APPEL` retiré d'`inscrire` | **survit** (F3)           |
| M11 | panne d'une ligne qui arrête le passage | **survit** (F3)           |

## Pour passer à BON

F1 (pré-filtre de la réparation), F2 (décision écrite sur l'interrupteur), F3 (tests M1, M11, M10), F4 (`try` autour
de l'import). Le reste peut suivre.
