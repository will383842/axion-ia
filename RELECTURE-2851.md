# Relecture et audit argent — PR #2851 (`feat/prod-365-branchement`)

- **Relu le** : 3 décembre 2026, en lecture seule (aucune modification de la branche de la PR, aucune fusion).
- **Tête relue** : `05d347dcc` (un seul commit, « feat(contenu): branchement du plan 365 »). ⚠️ La tête annoncée par la consigne, `98f1a898b`, **n'existe pas** dans le dépôt : la branche a été réécrite. Tout ce qui suit porte sur `05d347dcc`.
- **Plan** : `docs/contenu/PROD-365-BRANCHEMENT.md`.

## Verdict : À CORRIGER (une correction courte avant allumage, le reste peut suivre)

Le cœur tient : éteint par défaut sans accès base, un sujet par jour de Paris, verrou du jour atomique sur une vraie base, aucun dépassement du plafond global, aucune nouvelle boucle de dépense, la garde de publication ne touche pas les autres origines, le tick ne casse pas les campagnes. **Un trou sur la relecture humaine (D1)** : l'« approbation en lot par note » de la console publie les articles du plan sans que personne les lise, alors que la PR et le plan annoncent une relecture humaine que seule une PR peut lever. Correctif d'une ligne. Rien ne coûte d'argent tant que `CONTENT_PLAN_365` est absent : la fusion est sans effet en production, mais **D1 doit être corrigé avant l'allumage**.

## Ce qui a été fait pour essayer de casser

1. Les 67 tests ciblés de la PR passent (`plan-365`, `relecture-obligatoire`, `orchestrator-plan-365`, `content-publish-worker-plan-365`).
2. **15 mutations** du code : 14 font rougir au moins un test, 1 survit (D6). Détail plus bas.
3. **Verrou du jour sur un vrai PostgreSQL 16** (table `content_gen_config` créée à l'identique, `prendreVerrouJourPlan365` appelé par `tsx`, sans simulation) :
   - 20 appels concurrents la première fois : **1 `true`**, 17 `false`, **2 exceptions P2002** (l'`upsert` de Prisma n'est pas atomique, cf. D4) ;
   - même jour ensuite : `false` ; jour suivant, 20 concurrents : **exactement 1 `true`** ;
   - valeur sans clé `jour` (`{}`) : **`false` pour toujours** (cf. D3).
4. **Changement d'heure** (`debutJourParis`, `jourParis`) : 9 instants autour du 25/10/2026 et du 28/03/2027 : tous justes (minuit de Paris = 22:00 Z en été, 23:00 Z en hiver, y compris le jour même du changement).
5. Pré-contrôle « doublon publié » rejoué sur les 134 slugs de l'instantané du dépôt (`og-blog-manifest.ts`) : **0 sujet écarté** ; aucun mot-clé principal d'un seul mot (pas de sur-écartement par inclusion de slug).
6. Lecture de tous les chemins de publication : `prisma.article.create` n'existe que dans `content-publish-worker.ts` ; `reviewedBy` n'est posé que par des actions de console (`session.userId`), jamais par un automate.

## Les sept points demandés

| # | Exigence | Résultat |
| - | -------- | -------- |
| 1 | Éteint par défaut, aucun effet ni accès base | **Tenu.** `plan365Allume` = `"true"` exact ; `tickPlan365` sort avant tout port (test 7 avec ports qui lèvent, mutation M1 rougit). `creerPortsPlan365` ne touche pas la base ; `getContentGenQueue()` est déjà instanciée par la reprise du retard. La garde de publication ne s'applique qu'aux charges portant `plan365`, qui n'existent pas tant que le plan est éteint. |
| 2 | Un sujet par jour de Paris, jamais deux fois, ticks concurrents, redémarrage, changement d'heure | **Tenu.** Trois couches vérifiées : clé `@unique` `plan365:v1:<id>` (tous statuts, donc un écarté ne revient jamais) ; comptage depuis minuit de Paris (DST juste) ; compare-and-set **atomique mesuré sur Postgres** (une seule prise sur 20). Redémarrage entre création de ligne et `queue.add` : ligne `queued` orpheline, comptée pour le jour et pour le plafond, relancée une fois par `sweepStuckJobs` (même ligne, pas un second sujet). Réserves : D2, D3, D4 (perte de jour ou plan bloqué, jamais un doublon). |
| 3 | Plafonds de coût, pas de boucle qui dépense | **Tenu.** Le sujet prend une place de `globalRoom` (calculé depuis `plafondGenerationEffectif`, 3/jour sous relecture obligatoire) **après** la reprise du retard, et `countConsumedToday` le compte aux ticks suivants (tous jobs non `cancelled` créés le jour UTC) : aucune place rendue, aucun dépassement. Un sujet écarté = ligne `cancelled`, aucun appel fournisseur, aucune place. Le module du plan n'appelle aucun fournisseur. `ESSAIS_PAR_TICK_MAX = 3` borne les écarts (M14 rougit). Hérité, non ajouté : un job de génération en échec a 5 tentatives BullMQ (`CONTENT_GEN_JOB_OPTIONS`) puis la reprise du retard (`maxRetries`, une place du plafond par relance) — même régime que tout job existant. |
| 4 | Rien ne se publie sans porte qualité et relecture humaine annoncée | **Partiel → D1.** La garde `relecture_humaine_plan_365` est au bon endroit (avant toute insertion, indépendante de la case, M12 rougit), lit `inputPayload` chargé par `include: { job: true }`, et l'unique chemin d'insertion d'article passe par elle. Mais l'approbation en lot par note pose un `reviewedBy` humain sans lecture et lève la garde. |
| 5 | La garde ne bloque ni ne modifie les articles des autres origines | **Tenu.** `relectureExigeeParOrigine` n'est vraie que pour un objet `plan365` (tests de forme : `null`, chaîne, tableau → faux) ; test « job sans plan365, politique libre → publié ». Seul effet sur les autres : une place de moins par jour pour les campagnes, documenté (§ 9) et à valider par Will. |
| 6 | Le tick ne peut pas échouer pour les autres travaux | **Tenu, avec une mesure précise de ce que « les lectures échouées font lever le tick » coupe.** L'exception sort de `tickPlan365`, **pas** de `processJob` : elle est attrapée (`content-orchestrator-worker.ts:924`), `globalRoom` reste intact, campagnes et reprise continuent (test 26 ; mutation M11 qui retire le `catch` rougit). Ce qui est coupé : **le sujet du plan seulement**, et — parce que la lecture des articles publiés vient **après** la prise du verrou — **pour toute la journée**, pas pour 15 minutes (D2). L'échec n'est écrit qu'en `console.warn`, sans Sentry (D5). |
| 7 | Tests réels (rougissent) | **Oui, à une exception.** 14 mutations sur 15 rougissent ; M7 survit (D6). Le test du compare-and-set est simulé ; le comportement réel a été mesuré ici sur Postgres. |

## Défauts, classés

### D1 — Important : l'approbation en lot publie les articles du plan sans relecture
- **Où** : `src/server/actions/content-gen/review.ts:318` (`bulkApproveReviews`, filtre `ecarte`).
- **Constat** : l'action « approuver tout au-dessus de la note N » pose `reviewedBy: session.userId` et `reviewNotes: "[bulk approve] score >= …"` puis enfile la publication. La garde de la PR ne vérifie que `reviewedBy` : elle laisse passer. Les contenus Journée IA sont exclus du lot (`exigeRelectureHumaine`) ; ceux du plan ne le sont pas. Or la PR et le plan (§ 8.3) annoncent que la publication sans relecture du plan « ne pourra changer que par une PR, pas par une case » : un bouton de lot, c'est une case.
- **Correctif** : dans le calcul de `ecarte`, ajouter `|| relectureExigeeParOrigine(r.job.inputPayload)` (import depuis `@/server/content-gen/quality/relecture-obligatoire`), plus un test « un job plan365 n'est jamais approuvé en lot ». L'approbation unitaire (`approveReview`) reste le seul chemin.

### D2 — Moyen : une lecture échouée après le verrou perd le jour entier
- **Où** : `src/server/content-gen/plan-365/plan-365.ts:212-217`.
- **Constat** : `prendreVerrouJour` est pris **avant** `articlesPublies()`. Une erreur passagère de base sur cette lecture (simple `findMany`) fait sortir le tick avec le verrou posé : les ticks suivants rendent `verrou_perdu` jusqu'à minuit. Sans coût, mais le plan glisse d'un jour pour un incident de quelques secondes.
- **Correctif** : lire `articlesPublies()` avant `prendreVerrouJour` (lecture seule, ne change rien à l'exclusion mutuelle). Le verrou ne couvre alors que les écritures (`ecarter`, `enfiler`), ce qui garde la propriété « un échec n'est pas une rafale ».

### D3 — Moyen-faible : le compare-and-set ne prend jamais le verrou si la valeur n'a pas de clé `jour`
- **Où** : `src/server/content-gen/plan-365/plan-365-io.ts:29`.
- **Constat (mesuré sur Postgres 16)** : `NOT: { value: { path: ["jour"], equals: jour } }` vaut `NULL` quand la clé manque (logique à trois valeurs) : `count = 0` à chaque appel. Une ligne `plan365_dernier_jour` réécrite à la main (ou par un futur écran générique de réglages) à `{}` arrête le plan **en silence**, journal `verrou_perdu` à chaque tick.
- **Correctif** : `$executeRaw` `UPDATE content_gen_config SET value = jsonb_build_object('jour', $1), "updatedBy" = 'plan-365', "updatedAt" = now() WHERE key = 'plan365_dernier_jour' AND (value->>'jour') IS DISTINCT FROM $1` (retour = nombre de lignes), ou un `OR` explicite sur le chemin absent ; test sur la valeur `{}`.

### D4 — Faible : premier allumage, l'`upsert` concurrent lève P2002
- **Où** : `src/server/content-gen/plan-365/plan-365-io.ts:21`.
- **Constat (mesuré : 2 exceptions sur 20 appels)** : l'`upsert` de Prisma avec `update: {}` n'est pas un `INSERT … ON CONFLICT`. L'exception sort avant le verrou : rien n'est enfilé, le tick suivant (15 min) réussit. Inoffensif avec `concurrency: 1`, bruyant avec deux workers.
- **Correctif** : attraper P2002 autour de l'`upsert` et continuer vers le compare-and-set.

### D5 — Faible : un plan durablement en panne est invisible
- **Où** : `src/server/queue/workers/content-orchestrator-worker.ts:924-930`.
- **Constat** : l'échec n'est qu'un `console.warn`. Une panne permanente (D3, schéma, file) ne déclenche aucune alerte ; on s'en aperçoit au bout de jours sans article du plan.
- **Correctif** : `captureWorkerError("orchestrator", …, err)` dans le `catch` (le module est déjà importé par ce worker) ; éventuellement journaliser aussi `verrou_perdu` répété au-delà de minuit + 1 h.

### D6 — Faible (test) : l'exclusion des `cancelled` du comptage du jour n'est pas verrouillée
- **Où** : `src/server/content-gen/plan-365/plan-365-io.ts:51` ; test absent dans `plan-365-io.spec.ts`.
- **Constat** : la mutation M7 (retirer `status: { not: "cancelled" }`) laisse les 67 tests verts. Sens prudent (on compterait plus), mais le plan § 4.3 en fait une règle : un écarté ne doit pas consommer le jour.
- **Correctif** : un test qui vérifie la clause `where` de `compterPlanCreesDepuis`.

### D7 — Nit : la « pureté » de `plan-365.ts` n'est que textuelle
- **Où** : `src/server/content-gen/plan-365/plan-365.ts:12` ; test `plan-365.spec.ts:328`.
- **Constat** : `plan-365.ts` importe `levenshteinSimilarity` de `quality/dedup-guard.ts`, qui importe `@/lib/prisma`. Le module « PUR » charge donc Prisma par transitivité ; le test de pureté ne lit que le texte du fichier.
- **Correctif** : extraire `levenshteinSimilarity` dans un module sans dépendance, ou assumer et corriger l'en-tête.

### D8 — Nit : documentation
- `docs/contenu/PROD-365-BRANCHEMENT.md:3` dit encore « conception seule… aucun code produit n'est livré » : faux depuis cette PR.
- `.gitleaksignore:54` vise le commit `f9c300f9…`, **absent** du dépôt (historique réécrit) : l'entrée est morte. Si gitleaks ne signale plus rien sur `05d347dcc`, la retirer.

## Mutations jouées (code de la PR modifié en local, puis restauré)

| # | Mutation | Tests rouges |
| - | -------- | ------------ |
| M1 | allumage par toute valeur non vide | 1 |
| M2 | `>` au lieu de `>=` (2 sujets/jour) | 2 |
| M3 | verrou du jour ignoré | 1 |
| M4 | jour UTC au lieu de Paris | 2 |
| M5 | début de jour = minuit UTC | 1 |
| M6 | `deja_present` consomme une place | 1 |
| **M7** | **comptage du jour inclut les `cancelled`** | **0 (survit, D6)** |
| M8 | compare-and-set sans condition | 1 |
| M9 | P2002 non traité dans `enfiler` | 1 |
| M10 | `globalRoom` non décrémenté | 1 |
| M11 | exception du plan non attrapée | 1 |
| M12 | garde de publication retirée | 1 |
| M13 | garde sans `return` | 3 |
| M14 | 365 essais par tick | 1 |
| M15 | place 0 acceptée | 2 |

## Décisions ouvertes (rappel, pas des défauts)

- Vérification des faits : recommandation du plan conservée (n'allumer `CONTENT_PLAN_365` qu'une fois `CONTENT_GEN_FACTCHECK_CLAUDE` allumé).
- Le plan prend une des 3 places du jour avant les campagnes : à valider par Will.
