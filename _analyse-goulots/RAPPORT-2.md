# Rapport 2 — Goulots de la mise en ligne (deploy-coolify.yml, Dockerfile, build)

Périmètre : `.github/workflows/deploy-coolify.yml`, `Dockerfile*`, scripts de build.
Analyse seulement : aucun workflow ni fichier existant n'a été modifié.

**Sources des chiffres.**

- `donnees/runs.tsv` : les 241 exécutions de « Build & Deploy » (01/12 05:43 → 11/12 16:15 UTC).
- `donnees/prs.tsv` : 735 PR fusionnées.
- **En plus**, lus avec `gh run view <id> --json jobs` (en lecture seule) : la durée de chaque job et
  de chaque étape pour les **129 exécutions réelles** (celles de plus de 5 min). Le journal complet du
  build du run `48164127613` (08/12) a servi pour le détail du `docker build`.
- Partout : **MESURÉ** = calculé sur ces données ; **SUPPOSÉ** = déduit, non vérifié.

---

## 0. D'abord : les « 37 minutes » sont un chiffre trompeur (MESURÉ)

La médiane de 37 min mélange deux populations qui n'ont rien à voir :

| Population (runs.tsv)                                                | Nombre      | Durée médiane           |
| -------------------------------------------------------------------- | ----------- | ----------------------- |
| Passages planifiés **sautés** par `precheck`                         | 111 sur 118 | **0,1 min**             |
| Exécutions **réelles** (> 5 min), dont 122 manuelles et 7 planifiées | 129         | **41,9 min** (p90 49,5) |

Dans une exécution réelle, le temps se répartit ainsi (médianes sur 126-129 runs, `gh run view`) :

| Moment, compté depuis le lancement           | Médiane      | p90      |
| -------------------------------------------- | ------------ | -------- |
| Début du build (attente d'un runner)         | 0,1 min      | 5,9 min  |
| **Site en ligne** (fin du job `deploy`)      | **16,9 min** | 23,1 min |
| **Worker en ligne** (fin de `deploy_worker`) | **21,8 min** | 30,3 min |
| Fin de l'exécution (Lighthouse fini)         | 41,8 min     | 49,5 min |

**Le code arrive donc en production en ~17 min, pas en 37 ni en 42.** Les ~25 dernières
minutes sont du contrôle **après** la mise en ligne (Lighthouse). Elles ne retardent pas la
production, mais elles occupent le workflow, ce qui fait sauter le train horaire (voir goulot n° 2).

Durée de chaque job d'une exécution réelle (MESURÉ, n = 124 à 129) :

| Job                                       | Médiane  | p90  | Sur le chemin critique du site ? |
| ----------------------------------------- | -------- | ---- | -------------------------------- |
| `precheck` « Créneau de mise en ligne »   | 0,1      | 0,1  | oui                              |
| `build` « Build & push image to GHCR »    | **13,7** | 15,3 | **oui**                          |
| `typecheck` (en parallèle du build)       | 3,4      | 4,0  | non (plus court que le build)    |
| `deploy` « Trigger Coolify deploy »       | 2,9      | 3,4  | **oui**                          |
| `deploy_worker` (après le site)           | 4,7      | 5,2  | oui pour le worker               |
| `lhci` « Lighthouse CI post-deploy gate » | **24,5** | 28,0 | non, mais garde le run ouvert    |
| `warm` (préchauffage du cache)            | 7,4      | 8,4  | non                              |
| `indexnow`                                | 0,7      | 0,8  | non                              |
| `notify` (Telegram)                       | 0,3      | 0,4  | non                              |

Le détail du `docker build` (étape `Build & push image`, 12,0 min de médiane), lu dans le journal
du run `48164127613` :

| Phase du `docker build`                                           | Durée       | Ligne                                   |
| ----------------------------------------------------------------- | ----------- | --------------------------------------- |
| Démarrage de BuildKit + chargement du contexte                    | ~0,4 min    | —                                       |
| Étage `deps` : `pnpm install` **refait** (cache non repris)       | 21 s        | `Dockerfile:42`                         |
| `COPY --from=deps node_modules`                                   | 24 s        | `Dockerfile:157`                        |
| `prisma generate`                                                 | 9 s         | `Dockerfile:189`                        |
| `next build --webpack` : **compilation**                          | **7,1 min** | `Dockerfile:216-219`, `package.json:31` |
| `next build` : génération statique (**550 pages**, et non 17 629) | 29 s        | idem                                    |
| `next build` : « Collecting build traces »                        | **1,7 min** | idem                                    |
| Installation de `prisma-cli` par npm                              | 7 s         | `Dockerfile:240-245`                    |
| Étage `runner` (copies) + export + poussée GHCR + cache           | ~1,7 min    | `deploy-coolify.yml:382-390`            |

---

## 1. Les 5 goulots, classés par minutes perdues par jour

Base de calcul : 13,4 exécutions réelles par jour (129 en 9,65 jours) et 76 PR fusionnées par jour
(735 en ~9,7 jours). Deux unités, à ne pas additionner :

- **attente** = délai que subit une PR entre sa fusion et sa mise en ligne ;
- **min-machine** = minutes de runner GitHub consommées.

| #   | Goulot                                                                                                                       | Minutes perdues par jour (MESURÉ)                                                                                                                 | Effet visible                                                                                          |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 1   | **Le départ du déploiement dépend d'un humain** : le train planifié ne roule presque pas, 122 lancements manuels             | **Attente fusion → lancement : médiane 45 min, p90 206 min** par PR, soit ~3 400 PR-minutes d'attente par jour ; **12,6 lancements manuels/jour** | Une PR fusionnée attend **64 min** (médiane) pour être en ligne, **224 min** au p90                    |
| 2   | **Lighthouse après mise en ligne : 24,5 min** dans le même workflow                                                          | **324 min-machine/jour** ; **42 passages planifiés sautés** en 10 jours parce qu'un run était encore « en cours »                                 | Le run dure 42 min au lieu de 22 ; 2 des 5 échecs du workflow sont Lighthouse seul, site bien en ligne |
| 3   | **Le build de l'image : 13,7 min sur le chemin critique**                                                                    | **183 min/jour de chemin critique** (13,7 × 13,4), 173 min-machine/jour                                                                           | 81 % du temps « lancement → site en ligne » (13,7 sur 16,9)                                            |
| 4   | **Le worker est reconstruit depuis les sources par Coolify, après le site**                                                  | **66 min/jour** (4,9 min d'écart site → worker × 13,4) ; 61 min-machine/jour                                                                      | Le Telegram « déploiement réussi » attend le worker : ~22 min                                          |
| 5   | **Travail refait ou sans effet sur le délai** : typecheck déjà fait par Gate A sur `main`, `warm` de 7,4 min, builds annulés | **44 + 100 min-machine/jour** ; 2 builds annulés en vol (~12 min chacun)                                                                          | Aucun effet sur le délai de mise en ligne : coût en file de runners partagée avec la CI                |

---

## 2. Cause racine de chaque goulot

### Goulot 1 — Le départ dépend d'un humain (le plus coûteux)

**Ce qui est MESURÉ :**

- Les 123 lancements manuels sont **tous** faits par le compte du propriétaire (`gh api …/runs`,
  `triggering_actor`). Les sessions IA utilisent ce même compte : on ne peut pas séparer les clics
  humains des `gh workflow run` des sessions.
- **53 des 122** lancements manuels partent **moins de 2 min** après une fusion, **81** moins de
  10 min (médiane 4 min). C'est le geste « je fusionne puis je lance la mise en ligne ».
- **Avant le 10/12** (créneaux 12 h / 17 h / 22 h + nuit, 7 par jour) : 107 passages planifiés reçus
  pour ~122 attendus (88 %), arrivés avec un **retard médian de ~51 min** par rapport à l'heure du
  cron (p90 158 min). Le cron GitHub de ce dépôt arrive tard et pas toujours.
- **Depuis le train horaire** (`deploy-coolify.yml:59-60`, fusion #3491 le 10/12 à 16:20 UTC) :
  **un seul** passage planifié en ~24 h (le 11/12 à 08:28, 81 min après sa minute :07), contre ~23
  attendus. Sur la même période : 6 lancements manuels. **Le train horaire ne roule quasiment pas.**
- Sur les 111 passages planifiés sautés, **69** l'ont été parce que la prod servait déjà le dernier
  commit (un lancement manuel était passé avant), **42** parce qu'un autre run était en cours
  (`deploy-coolify.yml:120-130`).
- Avec un intervalle médian de 76 min entre deux mises en ligne et 5,8 PR emportées par mise en ligne,
  une PR attend en médiane **45 min** avant que quelqu'un lance, puis 17-19 min de mise en ligne.

**Cause racine :** depuis le 08/10, une fusion ne déclenche plus rien (`deploy-coolify.yml:58`,
verrouillé par `tests/unit/ci/deploiement-a-heures-fixes.spec.ts:39-45`), et le remplaçant — le cron —
n'est pas fiable sur GitHub (retards et pertes mesurés ci-dessus). Le seul moyen sûr reste le
lancement à la main, d'où 12,6 lancements/jour.
**SUPPOSÉ :** la perte quasi totale du cron horaire vient de la charge de GitHub à la minute 07 ou
d'un ré-enregistrement du planning après la fusion #3491 ; rien dans les données ne le prouve.

### Goulot 2 — Lighthouse garde le workflow ouvert 25 min

- Le job `lhci` (`deploy-coolify.yml:976-990`) mesure **8 URL** (`:1046-1054`) en 4 passes : une de
  chauffe (`:1068`), une URL par URL (`:1103`), 2 runs desktop (`:1110`), 3 runs mobile (`:1194`),
  soit **~56 audits l'un après l'autre** sur un seul runner (MESURÉ : étape `Run lhci collect` 23,8 min
  de médiane).
- Il est dans le **même workflow** que la mise en ligne : tant qu'il tourne, le run est `in_progress`,
  et `precheck` saute le passage suivant (`:123-129`). MESURÉ : 42 passages sautés pour cette raison,
  et 26 lancements manuels sont partis pendant qu'un run tournait encore, à 33 min de son départ
  (médiane), donc en plein Lighthouse.
- Les 2 runs en « failure » (47167498938, 47227180362) n'ont échoué **que** sur Lighthouse : build,
  `deploy`, worker et `notify` étaient verts. Le site était en ligne ; le workflow s'est pourtant
  affiché rouge.

**Cause racine :** une mesure de **contrôle** (utile, c'est la seule mesure de performance réelle du
dépôt d'après AGENTS.md) est rangée dans le workflow de **livraison**, dont le statut sert de verrou.

### Goulot 3 — Le build de l'image (13,7 min sur le chemin critique)

- **Compilation webpack 7,1 min** : le cache webpack est coupé en production
  (`next.config.ts:128-129`, après un OOM en juin), le cache `.next/cache` n'est pas monté dans le
  Dockerfile (commentaire `Dockerfile:202-206`), et le build force webpack (`package.json:31`,
  `next build --webpack`). Chaque build compile tout depuis zéro sur un runner de 4 cœurs (`nproc` = 4).
- **« Collecting build traces » 1,7 min** : traçage des fichiers du mode `standalone`, refait à chaque fois.
- **Étage `deps` refait** (pnpm install 21 s + copie 24 s) : le cache GHCR est en `mode=min`
  (`deploy-coolify.yml:390`), qui n'exporte que les couches de l'image finale. L'étage `deps` n'en fait
  pas partie, donc il n'est jamais repris, alors que `pnpm-lock.yaml` change rarement. Ce `mode=min`
  est voulu : `mode=max` coûtait 10,4 min d'export (commentaire `:383-389`).
- **Rien n'est repris de la CI.** Gate B fait aussi un `next build`, mais sur la branche de la PR,
  et elle ne tourne pas sur `main` (AGENTS.md, section CI) : l'image de la tête de `main` n'existe
  donc nulle part avant que la mise en ligne la fabrique. Le build commence seulement **quand on lance**
  la mise en ligne, alors que le code était sur `main` en moyenne 45 min plus tôt.

**Cause racine :** le build est **à la demande et à froid**. Il démarre au lancement, sans aucun cache
de compilation, au lieu de démarrer quand le code arrive sur `main`.

### Goulot 4 — Le worker attend le site, puis est reconstruit sur le VPS

- `deploy_worker` (`deploy-coolify.yml:818-828`) ne part qu'après `finished` du site (règle D8b, voulue
  pour ne jamais faire deux déploiements Coolify en même temps). MESURÉ : 4,6 min d'attente du
  déploiement Coolify du worker.
- Le worker n'a pas d'image GHCR : Coolify le reconstruit depuis les sources avec `Dockerfile.worker`
  (`pnpm install` `:34`, `prisma generate` `:48`, copies `:66-87`) à chaque mise en ligne.
- `notify` attend `deploy_worker` (`:1739`) : le message Telegram de réussite arrive à ~22 min.

**Cause racine :** le worker est fabriqué **sur le VPS, en série après le site**, alors qu'il pourrait
être fabriqué sur GitHub Actions **pendant** le build du site, puis seulement tiré par Coolify.

### Goulot 5 — Travail refait, en concurrence avec la CI pour les runners

- `typecheck` (`deploy-coolify.yml:420-443`) : `pnpm install` + `prisma generate` + `tsc` = 3,4 min.
  Gate A · per-commit tourne **déjà** sur chaque push de `main` (747 runs `push`/`main` de
  « CI · Gates A + B » dans runs.tsv) et lance la même commande (`ci.yml:317`). Ce n'est pas sur le
  chemin critique (le build dure plus longtemps), mais c'est 44 min-machine/jour pour rien.
- `warm` (`:1318-1328`) : 7,4 min, 100 min-machine/jour, en parallèle : coût machine, pas de délai.
- Deux builds annulés par un lancement plus récent (`cancel-in-progress: true`, `:165-167`),
  runs 48013386618 et 48163036903 : ~12 min de build perdues chacun.

**Cause racine :** chaque étape a été ajoutée seule, sans regarder ce que la CI de `main` faisait déjà.
Effet limité sur la mise en ligne elle-même ; il pèse sur la file des runners, que le rapport de la CI
décrit comme saturée (jusqu'à 40 CI en même temps, LISEZ-MOI.md).

---

## 3. Correctifs précis

Aucun n'est appliqué. Ceux marqués **(Will)** touchent une décision écrite au dépôt et demandent son
accord avant toute PR.

| Réf.              | Correctif                                                                                    | Fichier et ligne                                                     | Gain estimé                                                                           | Effort                | Risque         |
| ----------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------- | -------------- |
| **C1**            | Sortir Lighthouse dans un workflow à part                                                    | `deploy-coolify.yml:976-1235` → nouveau `lhci-postdeploy.yml`        | Run de 42 → **~22 min** ; plus de passage sauté pour cause de Lighthouse (42 en 10 j) | 0,5 j                 | Faible         |
| **C2** **(Will)** | Construire l'image **à chaque arrivée sur `main`**, sans déployer                            | `deploy-coolify.yml:45-61` (déclencheur) et `:158-167` (job `build`) | Lancement → site en ligne : 16,9 → **~4-5 min** (SUPPOSÉ)                             | 1 j                   | Moyen          |
| **C3** **(Will)** | Mettre en ligne automatiquement quand une image neuve est prête (fin de C2), au lieu du cron | `deploy-coolify.yml:59-61` et `precheck` `:97-151`                   | Supprime l'attente médiane de **45 min** par PR et les ~12,6 lancements manuels/jour  | 0,5 j après C2        | Moyen          |
| **C4**            | Fabriquer l'image du worker sur GitHub Actions en parallèle, Coolify la tire                 | nouveau job à côté de `build` (`:158`) ; réglage Coolify du worker   | Worker : 4,7 → **~1,5-2 min** (SUPPOSÉ)                                               | 1 j + réglage Coolify | Moyen          |
| **C5**            | Remplacer le job `typecheck` par la lecture du verdict de Gate A sur ce SHA                  | `deploy-coolify.yml:420-443` et `needs` `:447`                       | 44 min-machine/jour ; 0 sur le délai                                                  | 0,5 j                 | Faible à moyen |
| **C6**            | Mesurer puis accélérer la compilation (turbopack, ou cache `.next/cache` borné)              | `package.json:31`, `Dockerfile:216-219`, `next.config.ts:128-129`    | **SUPPOSÉ** 2 à 5 min sur les 7,1 de compilation                                      | 1-2 j, mesure d'abord | Élevé          |
| **C7**            | Reprendre l'étage `deps` (cache de montage pnpm ou deuxième référence de cache)              | `Dockerfile:42`, `deploy-coolify.yml:382-390`                        | ~0,5-0,7 min                                                                          | 0,5 j                 | Faible         |

### C1 — Sortir Lighthouse du workflow de livraison (à faire en premier)

- **Changement.** Déplacer le job `lhci` (`deploy-coolify.yml:976-1235`) tel quel dans un nouveau
  fichier `.github/workflows/lhci-postdeploy.yml`, déclenché par
  `workflow_run: { workflows: ["Build & Deploy · GHCR + Coolify (axion-ia.com)"], types: [completed] }`
  avec `if: github.event.workflow_run.conclusion == 'success'`. Dans ce nouveau workflow :
  `LHCI_BUILD_CONTEXT__CURRENT_HASH` doit lire `github.event.workflow_run.head_sha`, sinon il prendrait
  le SHA de `main` au moment du déclenchement. Ajouter une alerte Telegram en cas d'échec, pour que le
  rouge reste visible.
- **Gain (MESURÉ pour la durée, estimé pour l'effet).** Le run de livraison passe de 41,8 min à
  ~21,8 min (fin du worker). La fenêtre pendant laquelle `precheck` saute le train passe de ~42 à
  ~22 min. Le workflow de livraison n'est plus rouge quand seul Lighthouse échoue (2 cas sur 5).
- **Ce qui peut casser.**
  - `tests/unit/ci/deploiement-worker-apres-site.spec.ts:166-167` cherche `lhci` dans
    `deploy-coolify.yml` ; `gate-mobile-et-inp.spec.ts:263` et `lhci-page-secteur-avec-epingle.spec.ts`
    lisent les commandes `lhci collect`. Ces tests doivent suivre le déplacement.
  - AGENTS.md décrit `lhci` comme « job de `deploy-coolify.yml` » : le texte est à mettre à jour.
  - Deux mises en ligne rapprochées : deux Lighthouse peuvent se chevaucher. Il faut un groupe de
    concurrence `cancel-in-progress: false` dans le nouveau fichier.
  - Le délai entre la fin de `deploy` et le début de Lighthouse augmente : le préchauffage du cache se
    fait toujours dans `warm`, sans changement.

### C2 — Construire l'image dès que le code est sur `main` (Will)

- **Changement.** Ajouter `push: branches: [main]` qui ne fait tourner **que** `build` (et le futur
  build du worker, C4), avec `cancel-in-progress: true` (déjà en place `:165-167`) : vingt fusions
  rapprochées ne donnent qu'un build, celui de la tête. Le job `deploy` ne tourne pas sur `push`. Au
  lancement (cron ou manuel), `precheck` regarde si l'image `ghcr.io/…/axion-ia:sha-<court>` existe déjà
  (`docker manifest inspect`) : si oui, on saute `build` et on va droit à `deploy`.
- **Pourquoi c'est sûr pour la production.** `deploy` utilise `:latest` (`Dockerfile.coolify-pull`).
  ⚠️ C'est le point délicat : un build sur `push` **ne doit pas pousser `:latest`**, sinon un
  redémarrage Coolify mettrait en ligne une version non choisie. Le build sur `push` pousse seulement
  `sha-<court>` ; le job `deploy` ajoute l'étiquette `latest` à cette image (`docker buildx imagetools
create -t …:latest …:sha-<court>`, quelques secondes) juste avant le POST Coolify.
- **Gain (SUPPOSÉ).** Lancement → site en ligne ≈ `precheck` 0,1 + retag ~0,3 + `deploy` 2,9 + un
  runner ~0,5 ≈ **4-5 min** au lieu de 16,9.
- **Coût machine.** Avec `cancel-in-progress`, au plus un build complet par période de 14 min de
  fusions : environ 13,7 × (nombre de « trous » d'au moins 14 min entre fusions). Ordre de grandeur
  (SUPPOSÉ) 40 à 60 builds/jour, contre 13 aujourd'hui, soit +370 à +650 min-machine/jour. C'est le
  prix du gain. **À arbitrer avec le rapport CI** : la file de runners est le goulot principal du dépôt.
  Variante moins coûteuse : ne construire sur `push` que si aucun build ne tourne déjà (pas
  d'annulation, le suivant reprend la tête).
- **Ce qui peut casser.** Le test `deploiement-a-heures-fixes.spec.ts:39-41` interdit tout `push:` :
  c'est le verrou de la décision du 08/10, à lever par Will et non à contourner. Le marqueur
  `x-axion-build-sha` reste juste (il est gravé au build, `deploy-coolify.yml:342`). Migrations :
  inchangées, toujours lancées par l'entrypoint de l'app au démarrage.

### C3 — Lancer la mise en ligne automatiquement (Will)

- **Changement.** Après C2, déclencher la mise en ligne à la fin d'un build réussi sur `push`
  (même workflow, job `deploy` avec `needs: build` et une condition), plutôt qu'avec le cron.
  Garder le cron comme filet et `workflow_dispatch` pour l'urgence. Pour éviter une mise en ligne par
  fusion : `deploy` garde son groupe `deploy-coolify` sans annulation (`:451-453`) ; s'il tourne déjà,
  le suivant attend et emporte la tête de `main`.
- **Gain (estimé à partir du MESURÉ).** L'attente médiane fusion → lancement (45 min) tombe à
  « temps du build » (~14 min, le build commençant à la fusion). Fusion → site en ligne : **~18 min en
  médiane** au lieu de 64, et plus du tout 224 min au p90. Plus aucun lancement manuel nécessaire
  (12,6 par jour aujourd'hui).
- **Ce qui peut casser.**
  - C'est revenir sur la décision du 08/10 (« une fusion ne déclenche plus rien »). La raison d'alors —
    une fusion pendant un build en vol le tuait — ne vaut plus avec la concurrence scindée et
    `deploy` non annulable.
  - **Fenêtre app ↔ worker** (AGENTS.md, D8b) : elle s'ouvre à chaque mise en ligne. Plus de mises en
    ligne = plus de fenêtres, pas de fenêtres plus longues. La règle « tolérer les deux versions dans
    les deux sens » reste la seule protection ; rien ne change pour les migrations.
  - Chaque mise en ligne fait une purge Cloudflare complète (`:716-736`) : plus de mises en ligne =
    plus de caches froids. À surveiller sur le LCP réel.

### C4 — Image du worker fabriquée sur GitHub Actions

- **Changement.** Un job `build_worker` en parallèle de `build`, qui construit `Dockerfile.worker` et
  pousse `ghcr.io/…/axion-ia-worker:sha-<court>` ; Coolify passe le worker en « tirer l'image »
  (comme le site, avec un `Dockerfile.worker-pull` d'une ligne). `deploy_worker` garde exactement son
  ordre D8b (après le site) : seul le travail fait par Coolify diminue.
- **Gain (SUPPOSÉ).** Le site met 2,6 min à se déployer en tirant son image (MESURÉ) ; le worker,
  plus léger, devrait faire autant ou moins. 4,7 → ~2 min. Telegram à ~19 min au lieu de 22.
- **Ce qui peut casser.** Le réglage Coolify du worker (à faire à la main par Will). Le paragraphe
  d'AGENTS.md « le worker n'a pas de build, il interprète le TypeScript » et l'idée que le worker
  « atterrit avant l'app » par auto-déploiement Coolify : si l'auto-déploiement Coolify est coupé
  pour le worker, ce sens de la fenêtre disparaît (c'est mieux, mais la doc et
  `deploiement-worker-apres-site.spec.ts` doivent suivre).

### C5 — Ne plus refaire le typecheck

- **Changement.** Remplacer le job `typecheck` (`:420-443`) par une étape qui lit, via l'API, le
  résultat de « Gate A · per-commit » sur `github.sha` ; si absent ou rouge, lancer le typecheck comme
  aujourd'hui (repli). `deploy` garde `needs: [build, typecheck]`.
- **Gain (MESURÉ).** 44 min-machine/jour. Aucun gain sur le délai : le build est plus long.
- **Ce qui peut casser.** `notify` compte le typecheck (`:1736-1739`, test
  `l-annonce-de-deploiement-compte-le-typecheck.spec.ts`). Un SHA lancé à la main sans Gate A finie
  doit retomber sur le typecheck complet. Gain faible : à ne faire qu'après les autres.

### C6 — Accélérer la compilation (mesurer d'abord)

- **Piste A.** Essayer `next build` sans `--webpack` (turbopack) dans **une seule** PR de mesure, avec
  `pnpm bundle:check` et les budgets d'AGENTS.md. **SUPPOSÉ** : gain de plusieurs minutes sur 7,1, mais
  le découpage des chunks change, donc les cliquets (public 265 KB, admin 470 KB, shell 139 KB)
  peuvent bouger. Risque élevé.
- **Piste B.** Monter un cache `--mount=type=cache,target=/app/.next/cache` borné, et rétablir
  le cache webpack sur disque seulement (pas en mémoire). Le cache a été coupé pour OOM
  (`next.config.ts:120-129`) et pour le pic disque (`Dockerfile:202-206`) : à mesurer avec le moniteur
  déjà en place (`deploy-coolify.yml:258-272`). Un cache de montage ne survit pas d'un runner à l'autre
  sans export ; donc gain réel seulement avec un cache exporté, ce qui a déjà coûté 10,4 min.
  **Probablement pas rentable** : à ne tenter qu'après C2 (qui retire le build du chemin critique).
- **À noter.** AGENTS.md et les commentaires parlent encore de « 17 629 routes SSG ». Le journal du
  08/12 en compte **550** pré-rendues, générées en 29 s : la génération statique n'est plus le
  problème, la **compilation** l'est.

### C7 — Reprendre l'étage `deps`

- **Changement.** `RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install …`
  (`Dockerfile:42`), ou une seconde référence de cache `buildcache-deps` construite avec
  `--target deps` en `mode=max` (petite, rien à voir avec les 10 min de l'étage `builder`).
- **Gain (MESURÉ côté coût).** Au mieux les 45 s d'install + copie. Faible, sans risque : à glisser
  dans la PR de C2.

---

## 4. Ordre conseillé, et comment passer sous 15 minutes en sécurité

| Ordre       | Correctif                                 | Pourquoi dans cet ordre                                                           | Run (lancement → fin)  | Lancement → site        | Fusion → site (médiane)                   |
| ----------- | ----------------------------------------- | --------------------------------------------------------------------------------- | ---------------------- | ----------------------- | ----------------------------------------- |
| Aujourd'hui | —                                         | MESURÉ                                                                            | 41,8 min               | 16,9 min                | **64 min**                                |
| 1           | **C1** Lighthouse à part                  | Sans accord à demander, risque faible, gain immédiat sur le train                 | ~22 min                | 16,9 min                | ~55 min (moins de trains sautés, SUPPOSÉ) |
| 2           | **C2** image construite sur `main` (Will) | Retire le build du chemin critique                                                | ~10 min                | **~4-5 min**            | dépend du lancement                       |
| 3           | **C3** lancement automatique (Will)       | Supprime l'attente humaine, le plus gros poste                                    | ~10 min après le build | ~4-5 min après le build | **~18 min** (SUPPOSÉ)                     |
| 4           | **C4** worker en image                    | Raccourcit la fin du run, et la fenêtre app ↔ worker                              | ~7 min                 | ~4-5 min                | ~18 min                                   |
| 5           | **C5**, **C7**                            | Économies de runners, petit gain                                                  | —                      | —                       | —                                         |
| 6           | **C6**                                    | Seulement si la compilation redevient le chemin critique ; risque sur les budgets | —                      | —                       | —                                         |

**Sous 15 minutes, et ce qui protège les migrations et les deux conteneurs :**

- Avec C1 + C2, une mise en ligne lancée met **~4-5 min** jusqu'au site et **~10 min** jusqu'à la fin
  du run (SUPPOSÉ, calculé avec les durées MESURÉES de `deploy` 2,9 min et `deploy_worker` 4,7 min).
  Avec C4, la fin du run descend vers ~7 min.
- **Migrations** : aucun correctif ne touche `scripts/docker-entrypoint.sh` ni l'ordre « l'app migre au
  démarrage ». La vérification après une migration (AGENTS.md, `prisma migrate status`) reste la même.
- **Site puis worker** : l'ordre D8b (`deploy_worker` après `site_fini`, `:818-823`) est conservé par
  tous les correctifs. Le groupe `deploy-coolify` sans annulation (`:451-453`) et l'attente « Coolify au
  repos » (`:468-501`) sont conservés : jamais deux POST Coolify en même temps.
- **`:latest`** : la seule règle neuve à respecter est celle de C2. Un build qui n'est pas suivi d'une
  mise en ligne ne pose jamais `latest`.

**Ce qui reste à mesurer, faute de données :**

- la durée réelle d'un `deploy_worker` qui tire une image (C4) ;
- le nombre réel de builds par jour avec C2 (dépend du rythme des fusions et de l'annulation) ;
- la cause exacte de la perte du cron horaire depuis le 10/12 (un seul passage en ~24 h).
