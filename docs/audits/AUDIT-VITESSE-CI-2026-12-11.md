# Audit vitesse : d'une PR à la prod (2026-12-11)

Auditeur en lecture seule. Aucun fichier applicatif modifié. Question de Will : une PR met
4 à 5 h de bout en bout. Comment réduire fortement ce délai sans baisser la qualité (gates
A, B, D exigées) et sans dépasser 40 jobs simultanés (GitHub Pro) ?

## 0. Sources et méthode

- `gh run list` + API `actions/runs/{id}/jobs` sur les **30 dernières exécutions** de
  `ci.yml`, `deploy-coolify.yml` et `claude-credit-api.yml` (713 jobs). Durée d'un job =
  `completed_at − started_at`. File = `started_at − created_at`.
- **Tous** les runs du dépôt le 10/12 (386 runs, 2 318 jobs) et le 11/12 jusqu'à 13 h 40 UTC
  (105 runs, 1 014 jobs), pour la concurrence et la file sur toute la journée.
- Durées par étape (`steps[]`) des runs CI `48776107875` et déploiement `48770133974`.
- `gh pr list --state merged --limit 30` pour le délai entre l'ouverture et la fusion.
- En-tête `x-axion-build-sha` de la prod à 13 h 45 UTC.
- Les journaux bruts des jobs ne sont pas lisibles avec le jeton du robot : le détail par
  test Playwright (tests lents, nouvelles tentatives) **n'a pas été mesuré**.
- La protection de `main` n'est pas lisible avec ce jeton (réponse vide). Le dépôt accepte
  la fusion automatique (`allow_auto_merge: true`).

## 1. Où passent les 4 à 5 heures (mesuré)

| Étape                                        | Mesure                                                                                  | Part du total     |
| -------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------- |
| Codage par le robot (`claude`)               | médiane **12 min**, max 26 min (28 runs). Échecs « crédit » en 1 à 2 min                | faible            |
| CI d'un run complet (PR prête)               | **30 à 33 min** de bout en bout (7 runs verts)                                          | moyenne           |
| Runs CI annulés par un nouveau push          | **42 sur 71** runs de PR le 11/12 (59 %). Jusqu'à 11 runs pour une même branche         | **forte**         |
| Ouverture → fusion (CI + relecture + pilote) | médiane **~105 min**, de 37 à 468 min (30 PR fusionnées)                                | **forte**         |
| Fusion → mise en ligne                       | **14 min** si le déploiement part tout de suite ; **sinon plusieurs heures** (voir § 3) | **la plus forte** |

Exemple du jour : `f8f0914b3` (#3573), fusionnée à 11 h 30 UTC, **n'est toujours pas en
ligne à 13 h 45 UTC**. La prod sert `8a8ce8ad7` (#3574, fusionnée à 11 h 07, mise en ligne
par un lancement manuel 24 s plus tard). #3577 (12 h 20) attend elle aussi.

**Conclusion : le temps se perd surtout en ATTENTE (déploiement non déclenché, runs annulés
et relancés, attente du pilote), pas dans le calcul.** La CI elle-même est à ~32 min et
peut descendre vers ~24 min.

## 2. CI d'une PR : chemin critique

### 2.1 Durées par job (30 derniers runs de `ci.yml`)

| Job                                  | n   | Médiane     | Max  | File médiane |
| ------------------------------------ | --- | ----------- | ---- | ------------ |
| Gate B · tranche 1/2                 | 17  | **23,9**    | 25,4 | 0,0          |
| Gate A · couverture (morceaux 1-3/3) | 21  | 17,6 à 18,1 | 23,6 | 0,0          |
| Gate B · tranche 2/2                 | 17  | 16,9        | 18,4 | 0,0          |
| Gate B · build                       | 21  | **8,2**     | 10,5 | 0,0          |
| Gate A · per-commit                  | 29  | 3,0         | 4,8  | 0,0          |
| Gate D · Prisma migrate deploy       | 29  | 2,7         | 3,2  | 0,0          |
| Gate A · couverture (verdict)        | 26  | 2,0         | 2,4  | 0,0          |
| Portée de la PR, verdict Gate B      | —   | < 0,5       | —    | 0,0          |

(minutes)

### 2.2 Chemin critique (run `48776107875`, PR #3577)

```
0:00  Portée (0,3)
0:01  ├─ Gate A per-commit (1,7) · Gate D (2,7)              → hors chemin critique
0:01  ├─ Couverture ×3 (15,4 / 18,3 / 21,9) → verdict (2,3)   → fin 0:24
0:01  └─ Gate B build (7,5) ──► tranche 2/2 (15,2)            → fin 0:23
                              └► tranche 1/2 (24,8) → verdict  → fin 0:33  ◄ CHEMIN CRITIQUE
```

- **Chemin critique = build (8 min) + tranche E2E 1/2 (24 min) = ~32 min.**
- **Les deux tranches sont déséquilibrées** : étape « Playwright suite » = **1 305 s** pour la
  tranche 1 contre **763 s** pour la tranche 2 (même run). Écart de **9 min**, vu à chaque
  run (médianes 23,9 contre 16,9). Avec `fullyParallel: true`, `--shard` coupe par test : il
  y a donc des tests lents concentrés dans la première moitié, ou des nouvelles tentatives
  (`retries: 2` en CI). Les journaux ne sont pas lisibles avec ce jeton : à vérifier avec le
  rapport Playwright de la tranche 1.
- La couverture (~20 min avec le verdict) n'est **pas** sur le chemin critique tant que
  Gate B dépasse 22 min. La découper davantage ne gagnerait rien.
- Étape « Build » de Gate B = 401 s. Le cache webpack est coupé en prod (OOM de juin 2026,
  essai #2489 retiré) : ne pas y revenir sans lever cette coupure (AGENTS.md).
- Mise en place d'une tranche E2E : conteneurs 21 s, checkout 13 s, Playwright 22 s,
  base semée 16 s, soit ~1,5 min. Peu à gagner.
- Le cache pnpm (`setup-node cache: pnpm`) est déjà actif partout, de même que les caches
  ESLint, Prettier et tsc de Gate A. Le cache Playwright ne gagnait rien (19-21 s, AGENTS.md).
  Prisma generate prend quelques secondes. **Les caches ne sont pas le levier.**

### 2.3 PR qui ne touche que `src/features/apporteurs-reseau`

Le job `portee` ne fait que deux tris : « documents de suivi » (rien ne tourne) et « tests
unitaires seulement » (pas d'E2E). Tout fichier `src/**` lance **tout** : couverture ×3,
build, 2 tranches E2E, soit ~111 min-machine. Un tri plus fin (E2E filtré par zone,
`vitest --changed`) **baisserait la qualité** : les seuils de couverture sont globaux, et
une fonction partagée cassée ne serait plus vue par les parcours d'une autre zone. **Non
recommandé.** La seule économie sans risque est de **ne pas relancer** la CI pour rien (§ 2.4).

Un filtre `paths:` sur le déclencheur est exclu : les contextes exigés resteraient « en
attente » (`brouillon-sans-ci-lourde.spec.ts`).

### 2.4 Runs annulés : 40 % des minutes-machine jetées

Sur les 30 derniers runs de `ci.yml` : **769 min-machine dans des runs annulés**, contre
800 dans des runs verts et 350 dans des runs rouges. Le 11/12 : **42 runs de PR annulés
sur 71**. Exemples : `feat/fiches-unifier-plan` 11 runs, `train/fiches-apporteurs-1`
9 runs, dont des runs annulés après 25 à 30 min de calcul (ex. `48761756599`, 28 min).
La `concurrency` (`ci-<événement>-<ref>`, `cancel-in-progress: true`) fait bien son
travail : **c'est la discipline « brouillon puis prête une seule fois » qui n'est pas
tenue**, surtout sur les branches `train/*` et les corrections poussées en boucle.

### 2.5 Runners plus gros

Le dépôt est **public** : `ubuntu-latest` = 4 vCPU, minutes gratuites. Les runners plus
gros (« larger runners ») sont **payants** et réservés aux offres Team ou Enterprise, pas à
un compte Pro personnel. **Non disponible** sans changer d'offre.

## 3. Temps de file et limite de 40 jobs

| Jour                    | Runs `ci.yml`                                    | Pic de jobs simultanés                             | Jobs attendus > 60 s | Pire attente                  |
| ----------------------- | ------------------------------------------------ | -------------------------------------------------- | -------------------- | ----------------------------- |
| 10/12 (journée entière) | 347 (93 annulés, 155 rouges dont les brouillons) | **43** (de 10 h à 16 h UTC : 39 à 43 chaque heure) | **164 sur 2 318**    | **11,3 min** (couverture 2/3) |
| 11/12 (jusqu'à 13 h 40) | 81 (43 annulés)                                  | 34 (à 7 h UTC)                                     | **0 sur 600**        | 8 s                           |

- Le 10/12, la file était **saturée pendant 6 h** : les jobs lourds attendaient jusqu'à 11 min
  avant de démarrer, ce qui allonge d'autant chaque CI.
- Un run de PR complet occupe **jusqu'à 8 runners en même temps** (portée, Gate A, Gate D,
  build, 3 couvertures, puis 2 tranches). **Cinq PR prêtes en même temps remplissent les
  40 places.**
- Les crons ne pèsent presque rien (le 11/12, 3 runs planifiés sur tout le dépôt). Le
  déploiement occupe 1 à 6 runners pendant ~42 min, dont **28 min de Lighthouse** (§ 4).
- `claude-credit-api.yml` : 1 runner par robot, 12 min en médiane. Faible.

**Ce qui réduit la file** : supprimer les runs annulés (§ 2.4), ne passer en « prête » que
des PR finies, et regrouper les petites PR d'un même chantier dans une seule PR « train ».
Ne pas avancer le passage quotidien complet (`15 9 * * *` = 10 h 15 Paris), qui tombe en
plein pic : le passer à **5 h UTC** libère 8 runners pendant ~32 min aux heures de travail.

## 4. Déploiement

### 4.1 Durées (17 runs réels de `deploy-coolify.yml`)

| Job                       | Médiane  | Max  | Sur le chemin de la mise en ligne ?           |
| ------------------------- | -------- | ---- | --------------------------------------------- |
| Build & push image (GHCR) | 13,8     | 15,3 | **oui** (étape `docker build` 539 s le 11/12) |
| TypeScript strict         | 3,4      | 4,3  | non (en parallèle)                            |
| Trigger Coolify deploy    | 2,9      | 3,4  | **oui**                                       |
| Lighthouse post-deploy    | **28,7** | 29,3 | non, mais **garde le run ouvert**             |
| Warm edge cache           | 7,2      | 8,9  | non                                           |
| Worker (après le site)    | 4,2      | 5,2  | non (worker)                                  |

Lancement → site en ligne : **~13 à 17 min** (ex. 11 h 07 min 42 → 11 h 20 min 58).
Run complet : **42 à 47 min**, à cause de Lighthouse.

### 4.2 🔴 Le train horaire ne passe presque jamais

Le cron `7 * * * *` est en place depuis le 10/12 à 16 h 20 UTC (#3491). Depuis, **un seul
run planifié** (11/12 à 08 h 28, 81 min de retard) au lieu de ~21. Tous les autres
déploiements sont des **lancements manuels** (10 sur 11). Les autres crons du dépôt
subissent la même chose (le contrôle de disponibilité `*/5` n'a quasiment pas tourné) :
GitHub retarde ou **abandonne** les événements `schedule` quand il est chargé, sans le dire.

**Conséquence : une PR fusionnée attend en pratique le prochain lancement manuel.** C'est
le premier poste du délai de 4 à 5 h (cf. #3573, plus de 2 h 15 d'attente).

### 4.3 Lighthouse bloque le passage suivant

`precheck` saute le passage si **un autre run du workflow est en cours**. Le job `lhci`
(28 min) tourne **après** la mise en ligne mais garde le run « en cours » : pendant ces
28 min, tout passage planifié est sauté. Sur un rythme horaire, c'est un passage sur deux
perdu dès que deux fusions tombent à moins d'une heure d'écart.

### 4.4 Construire l'image pendant la CI de la PR ?

**Non recommandé.** La fusion en `squash` crée un nouveau SHA, et l'image porte ce SHA dans
`x-axion-build-sha` (contrôle d'atterrissage). Il faudrait reconstruire de toute façon. Le
gain réel est ailleurs (§ 4.2) : 14 min de build ne sont pas le problème, les heures
d'attente du déclenchement le sont.

### 4.5 Cache des couches Docker

Déjà en place : `cache-from/cache-to type=registry … :buildcache, mode=min`. Passer en
`mode=max` mettrait en cache les étapes intermédiaires (installation des dépendances) ; gain
estimé 1 à 3 min quand `pnpm-lock.yaml` ne change pas. L'historique OOM concernait
`type=gha`, pas le registre. Risque faible, gain modeste. À mesurer sur 3 runs avant de
garder.

### 4.6 Déploiement automatique dès la fusion

AGENTS.md interdit de remettre `push: branches: [main]` sans l'accord de Will. **Décision
à demander à Will** : un déclencheur `workflow_run` sur la fin verte de « CI · Gates A + B »
(événement `push` sur `main`, ~3 min) garderait le `precheck` et la concurrence du build
(`cancel-in-progress: true` regroupe les fusions rapprochées en un seul build). Les PR
qui portent une migration restent sûres : l'entrypoint migre au démarrage et la règle
« tolérer deux versions » d'AGENTS.md s'applique déjà. Ce n'est pas un retour au
`push` direct (le build ne part que si Gate A et Gate D ont réussi sur `main`), mais c'est
le même effet métier : à valider par Will.

## 5. Étape humaine et pilote

- **Relecture Opus après la CI verte** : elle ajoute sa durée (~10 à 20 min) au chemin.
  La lancer **dès que la PR passe en « prête »**, en parallèle de la CI. Si la CI rougit, la
  relecture est jetée : coût en jetons, pas en temps.
- **Fusion automatique** : `gh pr merge <n> --auto --squash` dès que la relecture dit
  « bon pour fusion ». GitHub fusionne à la seconde où les contextes exigés sont verts,
  sans pilote qui surveille. Le dépôt l'autorise déjà. **Aucune modification de la
  protection de `main`** : la fusion automatique attend justement les contextes exigés.
  ⚠️ Condition : les contextes exigés doivent bien être déclarés dans la protection (non
  lisible ici). Si aucun n'est déclaré, `--auto` fusionne tout de suite : vérifier avant.
- **Un seul déploiement par lot** : le pilote fusionne le lot, puis lance **un**
  `gh workflow run deploy-coolify.yml` (ou laisse le `workflow_run` du § 4.6 le faire). La
  concurrence du build regroupe déjà les fusions rapprochées.

## 6. Plan d'accélération (classé par gain)

| #   | Action                                                                                                                                                                                                                    | Gain estimé                                                                                                    | Risque                                                  | Effort | Touche la protection de `main` ?                             | Fichiers concernés                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Ne plus compter sur le cron : lancer `gh workflow run deploy-coolify.yml` **juste après chaque lot de fusions** (procédure du pilote), puis, sur décision de Will, déclencheur `workflow_run` après la CI verte de `main` | **60 à 180 min** (attente observée de 2 h 15 ce jour → 14 min)                                                 | faible (manuel) / moyen (`workflow_run`, décision Will) | faible | non                                                          | procédure du pilote ; `.github/workflows/deploy-coolify.yml` (`on:`) ; `tests/unit/ci/deploiement-a-heures-fixes.spec.ts`                        |
| 2   | Fusion automatique native `gh pr merge --auto --squash` + relecture Opus lancée **en même temps** que la CI                                                                                                               | **20 à 60 min** (attente du pilote + durée de la relecture)                                                    | faible                                                  | faible | non (vérifier que les contextes exigés sont déclarés)        | consignes du pilote et du robot ; `.github/workflows/claude-credit-api.yml` (étape PR)                                                           |
| 3   | Discipline brouillon tenue par le robot : PR ouverte en brouillon, **un seul** `gh pr ready` à la fin ; aucun push sur une PR prête dont la CI tourne                                                                     | **30 à 60 min par PR relancée** (un run complet perdu à chaque push) ; −40 % de minutes-machine ; file libérée | nul                                                     | faible | non                                                          | consigne du robot ; `.github/workflows/claude-credit-api.yml`                                                                                    |
| 4   | Sortir Lighthouse post-deploy du run de déploiement (workflow séparé en `workflow_run`), ou faire ignorer le job `lhci` par `precheck`                                                                                    | **jusqu'à 28 min** (passage suivant non sauté)                                                                 | faible (la mesure reste, elle ne bloque plus la file)   | moyen  | non                                                          | `.github/workflows/deploy-coolify.yml` (`precheck`, `lhci`) ; nouveau `lighthouse-post-deploy.yml` ; tests `tests/unit/ci/*` qui le verrouillent |
| 5   | Rééquilibrer Gate B : 3 tranches au lieu de 2 (ou isoler les tests lents de la tranche 1 après lecture du rapport Playwright)                                                                                             | **6 à 9 min** de CI (32 → ~24 min)                                                                             | faible (aucun test retiré) ; +1 runner par PR           | faible | non (le verdict « Gate B · per-PR » reste le contexte exigé) | `.github/workflows/ci.yml` (`gate-b.strategy.matrix.tranche`, `--shard`) ; `playwright.config.ts`                                                |
| 6   | Regrouper les petites PR d'un même chantier en une PR « train »                                                                                                                                                           | 30 min de CI par PR évitée ; file allégée                                                                      | faible                                                  | nul    | non                                                          | procédure                                                                                                                                        |
| 7   | Passage quotidien complet de `ci.yml` déplacé hors des heures de pointe (`15 9` → `0 5` UTC)                                                                                                                              | 0 à 11 min d'attente en file aux heures de pointe                                                              | nul                                                     | nul    | non                                                          | `.github/workflows/ci.yml` (`schedule`)                                                                                                          |
| 8   | Cache Docker `mode=max` sur le registre                                                                                                                                                                                   | 1 à 3 min de build                                                                                             | faible (à mesurer sur 3 runs)                           | faible | non                                                          | `.github/workflows/deploy-coolify.yml` (`cache-to`)                                                                                              |
| 9   | Tri plus fin de la portée (E2E par zone, `vitest --changed`)                                                                                                                                                              | 10 à 20 min                                                                                                    | **élevé : baisse de qualité**                           | moyen  | non                                                          | — **Non recommandé**                                                                                                                             |
| 10  | Runners plus gros                                                                                                                                                                                                         | 30 à 40 % de la CI                                                                                             | —                                                       | —      | non                                                          | **Indisponible** sur un compte Pro personnel                                                                                                     |

**Tout le plan (1 à 8) se fait sans toucher la protection de `main`.** Seul le n° 1 dans sa
version automatique (`workflow_run`) demande une décision de Will (règle « ne pas remettre
`push` sans accord »). Les n° 4, 5, 7 et 8 modifient des workflows verrouillés par des tests
`tests/unit/ci/*` : les mettre à jour dans la même PR.

### Temps cible de bout en bout

| Étape                          | Aujourd'hui (mesuré)              | Cible (actions 1 à 5)                                     |
| ------------------------------ | --------------------------------- | --------------------------------------------------------- |
| Codage robot                   | 12 min (médiane)                  | 12 min                                                    |
| CI                             | 32 min, × relances (59 % annulés) | **24 min**, une seule passe                               |
| Relecture Opus                 | après la CI (+10 à 20 min)        | **en parallèle** de la CI (0 min ajoutée)                 |
| Fusion                         | attente du pilote                 | **automatique**, à la seconde (< 1 min)                   |
| Attente du déploiement         | de 0 à plus de 2 h 15             | **0 à 5 min** (lancé dès le lot)                          |
| Build + mise en ligne          | 14 à 17 min                       | 13 à 16 min                                               |
| Contrôle (`x-axion-build-sha`) | quelques min                      | 2 min                                                     |
| **Total**                      | **4 à 5 h**                       | **~55 à 65 min** par PR (~75 min par lot de plusieurs PR) |

Sans même toucher les workflows (actions 1 manuelle, 2, 3 et 6 : procédures seulement), le
total descend déjà vers **~70 à 80 min**.

## 7. Constats annexes

- Le contrôle de disponibilité `uptime-external.yml` (`*/5`) dépend du même cron GitHub
  qui ne se déclenche presque plus : **la surveillance de la prod a des trous de plusieurs
  heures**. À déplacer vers une sonde externe (hors GitHub Actions).
- `delete_branch_on_merge: false` : les branches fusionnées s'accumulent. Sans effet sur
  la vitesse.

VERDICT: A CORRIGER
