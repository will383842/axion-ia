<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Charte

**Charte : `docs/charte/CHARTE-AXION-IA-COM.md` est la seule source de vérité ; règle d'or Axion-IA.com.** Couleurs, polices, logo, voix, détails visuels du hub (aperçus et code), déclinaisons par support (site, e-mails, PDF, réseaux, vidéos, console, imprimés), accessibilité et grille de contrôle « pages visuelles d'abord ». Recettes montrées en vrai : `docs/charte/charte-axion-ia-com.html`. Toute page neuve ou refaite la suit ; un changement de style se fait d'abord dans la charte (§ 17), sur décision de Will. Les jetons d'appoint `--color-pep-*`, `--color-role-*` et `--color-chart-*` de `globals.css` en viennent. Les anciennes chartes (`Design.md`, `_AUDIT/visual-style-guide.md`, ADR 0002, skill Qualiopi réf. 03) sont vidées ou réduites à un renvoi ; le bleu `--color-primary` n'est jamais une couleur de marque.

## Message et contenu : Guide de conviction v2

Avant d'écrire ou de modifier un texte visible (page, e-mail, article, fiche, script, consigne de rédacteur, réponse d'agent), lire le Guide de conviction v2, **document interne** : dépôt privé `axion-plans-prive`, `guide/v2/GUIDE-CONVICTION-V2.md` (sa « Page de tête » tient en une page) et `guide/v2/POSITIONNEMENT-WILLIAMS-22-12.md`. Il prime sur tout texte antérieur. Dans le code, la version condensée injectée aux rédacteurs est `src/server/content-gen/brand/guide-conviction.ts`. Règles courtes :

- Le sujet est la transformation des entreprises ; l'IA et les automatisations sont des moyens.
- Gains à dire en premier, sans en annoncer le nombre (marges, charges de personnel plus légères, chiffre d'affaires, productivité, trésorerie, rentabilité), comme un but, jamais comme un résultat acquis.
- Public visé : TPE et PME, associations, fédérations, collectivités, administrations.
- Chaque offre se vend seule : Journée IA, audit IA approfondi, formations IA, automatisations, mise en place. Hors Journée IA : « sur devis, après un échange ».
- Interdits : « Diagnostic IA », « abonnement », prix par mois, chiffre de gain sans source, faux client, suppression de postes, délai de rapport, date de création, « interlocuteur unique », « 3 à 5 tâches ou priorités » (audit ou Journée IA), acompte et conditions de paiement sur une page publique, « Nous n'annonçons jamais un gain à l'avance », « perd du temps et de l'argent », tout slogan autre que l'officiel.

## Performance budget (Web Vitals 2026 — voir `_AUDIT/AUDIT-WEB-VITALS-2026-*.md`)

Toute PR qui touche le code frontend doit respecter ces seuils sur les **15 pages stratégiques** :

- **LCP** ≤ 1 800 ms p75 (cible interne ; Google « good » = 2 500 ms)
- **INP** ≤ 100 ms p75 (cible interne ; Google « good » = 200 ms)
- **CLS** = 0 (cible interne stricte ; Google « good » = 0,1)
- **TBT** ≤ 150 ms (Lighthouse lab desktop)
- **First Load JS** ≤ 75 KB gz / route (cible V6)

Exception : `/appel` (réservation d'appel, iframe Calendly client-heavy) → INP ≤ 150 ms, First Load ≤ 110 KB gz.

Tout patch qui dégrade ces seuils requiert un STOP & ASK Will + ADR justifié.

⚠️ **Vérité des gates (rectifiée le 2026-08-15, audit GEO/AEO E2E — GEO-025).** Ce
paragraphe affirmait que Lighthouse CI et `size-limit` bloquaient les PR. C'est **faux**,
et l'a toujours été :

- **Le seul gate réellement bloquant est le `lhci` _post-deploy_** (job `lhci` de
  `.github/workflows/deploy-coolify.yml`), qui mesure 5 URLs de la **prod live** après
  l'atterrissage. Il échoue le workflow, donc il alerte — mais **après** la mise en ligne.
- **🔴 2026-08-24 — LES DEUX GATES PR QUI NE MESURAIENT RIEN ONT ÉTÉ RETIRÉES.** On les
  gardait « le temps de lire ce qu'elles rapportent une fois qu'elles rapportent quelque
  chose ». C'est lu, et voici ce qu'elles rapportaient (run `32666732630`) :
  - **`Lighthouse CI` (PR-time, 13 min) mesurait le RUNNER.** Elle échouait sur **11 URL
    sur 11**, toujours pareil : FCP 7,2 s, LCP 11,5 s, TBT 357 ms, performance 0,50. Au
    même moment, le `lhci` **post-deploy sur la prod live** (run `32668725236`) ne rendait
    **aucun** échec — un seul avertissement `interaction-to-next-paint / auditRan`, qui ne
    se mesure pas en laboratoire. Une gate qui déclare toutes ses cibles en faute pendant
    que la prod passe propre ne mesure pas ses cibles : elle mesurait un runner à 2 cœurs,
    chauffé par les 8 min de Playwright qui la précédaient.
  - **`Bundle delta vs main` (3 min) ne pouvait PAS aboutir.** `size-limit-action` relance
    un build complet pour comparer à `main` ; le step `Build` du même job prend **8 min**,
    et l'action portait `timeout-minutes: 6`. Un cap de 6 min sur un travail de 8 min n'est
    pas un garde-fou, c'est une garantie d'échec — et elle détruisait `.next` en partant.
  - Gain : **16 min sur les 37** de Gate B, et le risque de destruction de `.next` disparaît
    avec l'étape. Verrouillé par `tests/unit/ci/harnais-e2e-mesure-vraiment.spec.ts`, qui
    refuse désormais le RETOUR de `size-limit-action`, et par
    `tests/unit/ci/gate-b-a-ses-services.spec.ts`, qui exige que toute étape placée après la
    suite E2E déclare `always()` ou `!cancelled()`.
- **🟢 2026-08-24 — `pnpm bundle:check` EST DÉSORMAIS BLOQUANTE.** L'étape « Poids du
  bundle » (0 min) ne porte plus `continue-on-error`. Une PR qui alourdit le bundle
  au-delà d'un cliquet **rougit maintenant pour de bon**. Le raisonnement qui la
  maintenait muette était un faux dilemme (« soit muette, soit bloquante à 100 KB et
  toutes les PR ferment ») : la troisième voie était d'**aligner le seuil sur la mesure,
  puis de bloquer** — c'est-à-dire la doctrine écrite deux paragraphes plus bas, jamais
  appliquée à ce bucket. Verrouillé par
  `tests/unit/ci/poids-du-bundle-garde-vraiment.spec.ts`, qui refuse le retour du
  `continue-on-error` ET un cliquet reposé sous la mesure.
- **🟢 2026-09-06 — LE CLIQUET UNIQUE EST SCINDÉ : PUBLIC 265 KB, CONSOLE ADMIN 470 KB**
  (ADR 0049). Le bucket unique sommait tout hors `/appel` à 703 KB. Mesuré en séparant les
  populations sur un seul build : **public 254,36 kB (186 chunks) · console admin
  452,01 kB (311 chunks)**. Les deux tiers d'un budget de performance PUBLIQUE étaient
  occupés par des écrans authentifiés qu'aucune mesure Lighthouse ne regarde — donc le
  seuil était **trop lâche là où il comptait** (le public pouvait presque tripler) et
  **bloquant là où il ne comptait pas** (3,44 kB d'admin fermaient une PR de 30 commits).
  C'est aussi ce qui explique les recalages 700 → 702 → 703 en une journée par trois
  sessions : elles livraient toutes de l'admin. Le budget public est désormais **2,7 fois
  plus strict** qu'avant. Le bucket admin porte « hors budget Web Vitals » dans son nom :
  ne pas le lire comme une dette de performance publique.
  - ⚠️ **Le groupe de routes s'écrit `[(]admin[)]` dans un motif `size-limit`, jamais
    `(admin)` nu.** Mesuré : `(admin)/**/page-*.js` → 0 fichier, `[(]admin[)]/**/page-*.js`
    → 311. Et sur une NÉGATION la faute est **muette** : `(admin)/**` nu trouve 8 chunks de
    `chunks/app/api/admin/`, aucun n'est un `page-*.js`, donc l'exclusion n'exclut rien et
    le bucket public ré-avale la console en vert.
  - L'étape « Poids du bundle » est **déplacée après la suite E2E** avec
    `if: ${{ !cancelled() }}`. Un dépassement de 2,9 kB avait `skipped` toute la suite
    Playwright (run `33989952957`) : 37 min de CI pour un décompte d'octets et aucun signal
    fonctionnel. Elle bloque toujours ; ce qui change est QUAND on l'apprend.
  - `pnpm bundle:check` lance `scripts/ci/bundle-check.mjs`, pas `size-limit` nu : il
    vérifie **au moment de la mesure** que chaque motif correspond à ≥ 1 fichier ET que la
    partition des `page-*.js` (`/appel` + public + admin) est exacte et exhaustive. Le
    second est le seul qui discrimine la faute des parenthèses nues. Verrouillé par
    `tests/unit/ci/budget-public-et-admin-sont-separes.spec.ts`.
- **⛔ CE QUI N'EST MESURÉ PAR AUCUNE GATE : le First Load JS PAR ROUTE** (la cible ≤ 75 KB
  gz ci-dessus). `size-limit` ne sait pas exprimer un budget par route sur un glob — il
  **SOMME**. Le bucket qui prétendait le faire s'appelait « page chunks individuels » et
  comparait 654 KB de somme à 75 KB par route : impossible à passer, et muet sur chaque
  route. Il est renommé en **cliquet anti-croissance** (limite 700 KB à l'époque, calée sur
  la mesure ; scindé en public 265 KB / admin 470 KB le 2026-09-06, cf. le point ci-dessus).
  La doctrine renvoyait la question à Lighthouse ; Lighthouse n'y a jamais répondu. **Se
  mesure à la main** : `next build --experimental-build-mode compile` (~2 min) puis lecture
  de `.next/static/chunks/app/`.

  🔑 **Mais « à la main » ne vaut que pour les OCTETS, jamais pour le TEMPS** (mesuré le
  2026-09-03). Un poids de fichier est déterministe : une passe suffit, et un avant/après
  de deux builds compare bien deux versions du code. Une métrique de TEMPS ne l'est pas —
  sur le runner GitHub partagé, le TBT mobile des mêmes six pages a bougé de **+13 % à
  +36 %** entre deux runs du même jour, sans qu'une ligne de leur JavaScript ait changé
  (runs `33715874962` et `33743164143`). Un avant/après en deux passes ne distingue donc
  pas un patch de 40 KB d'une minute chargée sur la machine. **Les octets se lisent sur une
  passe ; le TBT, l'INP et le LCP se bornent sur plusieurs runs et se lisent en médiane** —
  c'est ce que fait `lighthouserc.postdeploy.mobile.json` (`aggregationMethod: median`,
  3 runs), et c'est pourquoi ses cliquets se calent sur le maximum observé de **deux** runs
  et non d'un seul.

- **⚠️ DETTE OUVERTE, CHIFFRÉE : le shell partagé pèse 135,75 kB.** Mesure de la dernière
  CI verte (run `32701301987`, 2026-08-24) : dépassement de **35,75 kB** sur la cible de
  100 KB (framework + main + main-app + webpack + polyfills, brotli). Ce bucket-là est
  honnête — cumulatif comme son nom l'annonce. ⚠️ Les deux chiffres qui circulaient
  auparavant dans ce fichier (135,78 puis 134,87) étaient tous les deux **faux** : lire la
  sortie de l'étape « Poids du bundle » d'un run récent, jamais cette page.
  Le bucket porte désormais un **CLIQUET à 138 KB** (mesure + ~2 KB de marge de bruit ; **relevé à 139 KB le 2026-11-11**, ADR 0075 — il ne doit plus monter sans réduction) et
  la **CIBLE de 100 KB reste écrite dans son nom**. Le cliquet n'excuse pas la dette : il
  empêche qu'elle grossisse, ce qui est le seul risque qu'une gate sache traiter. Abaisser
  ce seuil se fait APRÈS le travail de réduction — jamais avant, sous peine de rouvrir un
  rouge que personne ne peut fermer dans sa propre PR.
- ⚠️ **Le « bind loopback » n'a jamais existé** (mesuré le 2026-08-21). Ce paragraphe a
  affirmé que `next start` ne bindait pas sur 127.0.0.1 en CI. Il ne bindait rien parce
  qu'il n'avait **rien à servir** : l'étape `Bundle delta vs main` relançait `pnpm run build`
  dans le même répertoire juste avant, vidait `.next`, puis mourait en OOM — laissant le
  dossier sans `BUILD_ID`. Les 237 tests Playwright et les 5 URLs Lighthouse de Gate B
  mesuraient donc le vide (run 32443013208 : 209 failed, 0 passed).

Ne repassez pas les gates RETIRÉES (Lighthouse PR-time, `size-limit-action`) en bloquant
« au passage » : elles ne mesuraient pas leurs cibles. Et ne reposez jamais un ratchet sur
un seuil déjà dépassé — cela ouvre un rouge permanent sur toutes les PR. **Seuil aligné
d'abord, blocage ensuite** : c'est exactement ce qui a été appliqué au bucket « Shell
partagé » le 2026-08-24, et les cinq autres buckets étaient déjà verts sur la même mesure
(/appel 110 KB, somme anti-croissance 700 KB, /galerie 75 KB, /implantations 72 KB, et le
dernier à 30 KB) — l'étape est donc devenue bloquante **en passant**, ce qui est le seul
état dans lequel poser une gate.

Source de vérité : `_AUDIT/AUDIT-WEB-VITALS-2026-BUDGETS.md`.

## CI : brouillon = pas de CI lourde (CI-LOT1, 2026-11-08)

- Une PR **reste en brouillon pendant le travail** (règle pour tout agent : ouvrir en brouillon, ne passer en « prête » qu'une fois, à la fin du lot). En brouillon, Gate A (types, lint, gitleaks, anti-SIREN, admin-gardes…) et Gate D tournent ; la couverture ×3 et Gate B ×2 sautent ; `ready_for_review` relance tout.
- ⛔ Les deux VERDICTS exigés (« Gate A · couverture », « Gate B · per-PR ») **ne sautent jamais** : un contexte exigé `skipped` compte comme réussi pour GitHub (fenêtre de contournement sur le même SHA après `ready_for_review`). En brouillon, leur première étape « Refus en brouillon » les rend **rouges** (« verdict non rendu »). Une PR en brouillon est donc rouge sur ces deux contextes, par construction.
- `push: branches: [main]` est conservé : Gate A et Gate D tournent après chaque fusion ; couverture, Gate B et verdicts n'y tournent pas. Le passage quotidien (`schedule`) rejoue `main` en entier.
- Gate B build avec `SKIP_NEXT_TYPECHECK=true` ; la vérification de types (y compris `.next/types` via `next typegen`) est faite par « Gate A · per-commit ».
- Cache webpack de gate-b essayé puis retiré (#2489 → retour) : next.config.ts coupe le cache webpack en prod (OOM juin 2026), et le cache Playwright ne gagnait rien (19-21 s). Ne pas le refaire sans lever d'abord cette coupure.
- ⚠️ Un « Re-run » d'un vieux run lancé en brouillon rejoue `draft: true` : les verdicts restent rouges. Ne relancer que le run de `ready_for_review`, ou pousser un commit.

- **🔵 2026-11-27 (CI rapide, PR 1).** Le goulot est la file, pas la durée d'un run : ce qui compte est le nombre de minutes-machine par PR. Gate A rouge sur une PR **prête** ou en file de fusion ⇒ le job `coupe-circuit` annule le run (couverture et Gate B s'arrêtent, leurs verdicts rendent rouge) : les tests et l'E2E ne sont plus rendus dans la même passe que Gate A. Jamais sur `schedule`.
- Gate A met en cache ESLint, Prettier et `tsconfig.tsbuildinfo` (clé = lockfile + configs, `--cache-strategy content`) ; le passage quotidien tourne **sans cache**. Une règle ESLint typée ferait sortir le cache ESLint.
- Gate B : l'attente du nettoyage disque est après l'installation de Playwright, toujours avant `.next` et le build. Depuis le 2026-12-11 les runners font 145 Go dont 86 Go libres (run 48667196537) : le nettoyage ne s'exécute que s'il reste moins de 40 Go libres, sinon le marqueur `/tmp/liberation-disque.fini` est posé tout de suite et l'attente dure moins de 2 s. Verrouillé par `tests/unit/ci/coupe-circuit-ne-rend-jamais-vert.spec.ts` et `gate-a-caches-surs.spec.ts`.

- **🔵 2026-12-09 (discipline de PR, file des runners saturée : 352 runs de `ci.yml` en 24 h, 41 % annulés par un push).** Ouvrir la PR en **brouillon**, pousser tous les commits, passer en « prête » **une seule fois**.
- Pas d'update-branch ni de rebase inutile (`strict: false`) ; ne pas pousser pendant que la CI tourne (un push annule le run).
- `merge_group` est **inactif** sur un dépôt de compte personnel (pas de file de fusion possible).
- Gate B : « Poids du bundle » et « Poids par page de l'espace apporteur » tournent **juste après « Build »**, avant Playwright : un cliquet dépassé rougit en minutes, pas après ~20 min d'E2E. Toujours bloquantes.

- **🔵 2026-12-13 (CI complète ≈ 22 min, 37 le 10/12).** Gate A couverture en 4 morceaux ; Gate B = un build puis 4 tranches Playwright découpées PAR CHEMIN.
- **Gate 0 · forme** (#3639) : Prettier + ESLint sur les fichiers de la PR. Forme rouge ⇒ le run est annulé en 2-3 min ; ne rend jamais un contexte exigé vert. Avant de passer « prête » : `prettier --write` avec la version du dépôt (3.9.6).
- Robot de mesure quotidien `mesure-ci.yml` (#3635) : durées de la CI relevées chaque jour.
- **🔵 2026-12-22 / 23** : Gate A couverture en **5 morceaux**, Gate B en **5 tranches**. La liste des fichiers d'un morceau n'est plus passée en ligne de commande (limite système de 131 072 octets) : elle s'écrit dans un fichier que `vitest.config.ts` lit (`LISTE_FICHIERS_DE_TEST`, un chemin par ligne ; liste vide ou fichier absent = échec). Verrouillé par `tests/unit/ci/liste-des-tests-par-fichier.spec.ts`.

- **🔵 2026-12-27** : Gate B en **6 tranches** (la couverture reste en **5 morceaux** : à 6, une seule CI met 8 tâches en file et déclenche `garde-file-pret.yml`) ; PR « pages seulement » : tests ciblés en **2 parts** (le verdict refait l'union des parts) et 4 tranches E2E (2, 7, 8, 9).

## Pré-contrôle avant PR (lot L7, 2026-12-11)

- `pnpm pre-pr` (`scripts/ci/pre-pr.sh`) se lance en **routine cloud**, sur la branche de travail, **avant `gh pr ready`** (jamais sur un PC à court de mémoire : il fait `pnpm install` et peut construire le site). Base : `origin/main` (variable `PRE_PR_BASE`).
- Il rejoue, sur les fichiers touchés : Prettier, ESLint, types (si 13 Go de mémoire disponible), les gardes statiques de Gate A (liste lue dans `ci.yml`, vide = rouge), Vitest lié aux fichiers (plus les tests qui lisent des fichiers si le diff touche `.github`, `package.json`, `*.md`, `docs`, `prisma`), et `next build` + `bundle:check` + `bundle:apporteur` (si le diff touche le code du site et 14 Go libres).
- Résumé en trois listes OK / ROUGE / NON JOUÉ, code de sortie 1 s'il y a du rouge. **Indicatif : ne remplace aucune gate, la CI fait foi.**

## Build externalisé GitHub Actions + stubs Prisma/Redis (ADR 0026)

Depuis 2026-05-16 (recovery deploy), le build Docker est **externalisé sur GitHub Actions** (le VPS CPX42 ne suffisait plus, build SSG 17 629 routes saturait les 150 GB à ~117 GB peak). L'image est pushée sur GHCR public, et Coolify ne fait plus que `pull` via `Dockerfile.coolify-pull` (un-liner `FROM ghcr.io/will383842/axion-ia:latest`). Voir ADR 0026.

### ⚠️ Magic string `"stub.invalid"` — NE PAS TOUCHER sans propager

Le build GH Actions ne peut pas se connecter à la DB Postgres ni au Redis du VPS. Pour permettre `pnpm prisma:generate` + `pnpm build` (qui font des appels Prisma au SSG du sitemap/ressources/etc.), on injecte des **URLs stub** comme build-args :

```
DATABASE_URL=postgresql://stub:stub@stub.invalid:5432/stub
REDIS_URL=redis://stub.invalid:6379
SKIP_ENV_VALIDATION=true
BULLMQ_DISABLED=true
```

Deux clients sont **stub-aware** au niveau singleton :

- **`src/lib/prisma.ts`** : si `process.env.DATABASE_URL?.includes("stub.invalid")`, retourne un Proxy qui short-circuit toutes les queries vers `[] / null / 0 / { _count: { _all: 0 } }`. Les mutations throw (au build aucun call ne devrait muter).
- **`src/lib/redis.ts`** : si `process.env.REDIS_URL?.includes("stub.invalid")`, retourne un Proxy qui répond à toutes les commandes par null/no-op.

En outre, `src/server/exporters/knowledge-rss.ts` + `knowledge-sitemap.ts` font un **early-exit** explicite si la magic string est détectée, pour éviter même l'instanciation lazy du client.

**Conséquences sur le SSG** :

- Pages DB-dependent (sub-sitemaps `knowledge-*`, `/[locale]/ressources`, etc.) sont rendues vides au build
- L'ISR `revalidate=3600` les repopule sous 1h en prod (DATABASE_URL réel injecté par Coolify au runtime)
- Pas de blocage du build entier sur un call DB

**Si tu touches au code de build, RESPECTE ce contrat** :

- ❌ NE PAS changer la string `"stub.invalid"` sans la propager dans `prisma.ts`, `redis.ts`, `knowledge-rss.ts`, `knowledge-sitemap.ts`, `Dockerfile`, `.github/workflows/deploy-coolify.yml`
- ❌ NE PAS retirer le check `SKIP_ENV_VALIDATION === "true"` dans `env.ts` (sinon build fail sur Zod validation des 8 secrets prod absents en GH Actions)
- ❌ NE PAS retirer `BULLMQ_DISABLED=true` du Dockerfile builder stage (sinon BullMQ tente d'initialiser une connexion Redis au SSG)
- ✅ Si une nouvelle page SSG fait un appel DB direct au build, vérifier que le stub Proxy couvre la méthode utilisée OU ajouter un `if (process.env.DATABASE_URL?.includes("stub.invalid")) return <fallback>` early-exit dans la page
- ✅ Tests Vitest tournent avec un PrismaClient mock distinct (pas affecté par le stub Proxy build-time)

### ⚠️ La durée du build a DÉRIVÉ, puis est retombée

> **Mesure du 2026-10-17 (état actuel).** Sur un échantillon de 10 runs de `deploy-coolify.yml`
> dont le job `Build & push image to GHCR` a réussi (tous `workflow_dispatch`, du 2026-10-14
> au 2026-10-16 ; les runs `schedule` sont `skipped` par `precheck`) :
> **17 min 10 s à 23 min 40 s, médiane ~17 min 50 s** (9 runs sur 10 entre 17 min 10 s et
> 18 min 31 s, un à 23 min 40 s). Source : `gh run view <id> --json jobs`, `completedAt - startedAt`
> du job build (runs 38976024454, 38967711176, 38944880292, 38934661088, 38718943971,
> 38709858650, 38699307526, 38685990830, 38636944994, 38554045687). Trois builds plus récents
> (runs 38960873002, 39024182620, 39044234444, 16-17/10) ont un job build vert de 15 min 47 s à
> 18 min 59 s : l'ordre de grandeur (~18 min) tient. **Le « 47-56 min »
> ci-dessous est l'ancienne mesure du 2026-09-03**, gardée comme historique.
>
> **L'avertissement « fusionner pendant un build en vol le TUE » n'est plus vrai pour une
> fusion** : depuis le 2026-12-13 chaque fusion déclenche un passage, mais `precheck` le saute
> si un run plus ancien est en cours (cf. plus bas), et `_FILE-FUSION/fusion.ps1` ne teste plus
> les déploiements en vol (le commentaire d'en-tête du script, ligne 4, est périmé). Seul
> subsiste : le job `build` porte `cancel-in-progress: true` dans le groupe
> `build-<workflow>-<ref>`, donc **lancer un second run sur `main` (`gh workflow run`) pendant
> qu'un build tourne annule le premier**.

Ce paragraphe a annoncé « Job `build` (~25 min) » jusqu'au 2026-09-03. **C'est faux d'un
facteur deux**, et mesuré sur **trois runs**, par **deux sessions indépendantes**, en lisant
les `startedAt`/`completedAt` de chaque job — pas les bornes du run :

| Run                       | `Build & push image` | `Trigger Coolify deploy` | Total jusqu'à l'atterrissage |
| ------------------------- | -------------------- | ------------------------ | ---------------------------- |
| 33715874962 (`199d3978a`) | **48 min 59 s**      | 3 min 42 s               | ~53 min                      |
| 33683470223 (`4fc249110`) | **55 min 41 s**      | 7 min 44 s               | ~63 min                      |
| 33677644600 (`095d33ad0`) | **47 min 21 s**      | 4 min 12 s               | ~52 min                      |

**Build 47-56 min, atterrissage 52-63 min. Le plancher n'est jamais sous 47 : ne jamais
réserver un créneau de fusion à moins d'une heure.**

🔑 **Ce chiffre n'est pas une statistique de confort : c'est celui qu'on lit pour décider si
le créneau de fusion est libre.** Le workflow porte `concurrency: cancel-in-progress` —
fusionner pendant un build en vol le TUE, et la prod reste en arrière. Le 2026-09-03, une
session a réservé le créneau alors qu'un build tournait depuis 48 min : `gh pr list` ne
montre pas les déploiements en vol.

⚠️ **Deux précisions qui évitent de chercher au mauvais endroit :**

- **le job `deploy` n'est PAS le coupable.** Le « ~30 s à 28 min » annoncé plus bas est
  bon : mesuré 3 à 8 min sur les trois runs. **La dérive est entièrement dans le build** ;
- **`Lighthouse CI post-deploy` prend 25-26 min, mais il vient APRÈS l'atterrissage** : il
  n'entre pas dans le calcul du créneau. L'ajouter « par prudence » ferait attendre une
  demi-heure pour rien.

🔴 **MAIS IL ENTRE DANS LE CALCUL DU MOMENT OÙ L'ON FUSIONNE, ET CE N'EST PAS LA MÊME
QUESTION** (2026-09-13). Les deux phrases ci-dessus répondent à « quand MON code
atterrira-t-il ? » — et elles sont justes. Elles ne répondent pas à « puis-je fusionner
MAINTENANT ? ».

Entre l'atterrissage de la page et la fin du run, il reste ~25 min de Lighthouse plus le
préchauffage du cache. **Pendant toute cette fenêtre le run est `in_progress`, donc une
fusion l'annule** — et ce que l'on perd n'est pas le déploiement, qui est acquis, mais la
**seule mesure de performance réelle du dépôt** : les gates Lighthouse de PR ont été
retirées le 2026-08-24 parce qu'elles mesuraient le runner.

🔑 **Rien ne le signale.** Le déploiement a réussi, la page sert le bon SHA, et la gate
meurt en silence. C'est exactement la famille de défauts que ce fichier documente ailleurs
— un vert qui ne regarde pas.

⛔ **Le protocole du dépôt est qu'UNE SEULE session tient la file.** Les autres livrent
sans fusionner et préviennent quand c'est vert. Ça tient parce qu'un seul point observe
l'état des builds. Avant de fusionner soi-même : demander si quelqu'un opère.

**Avant de réserver un créneau, lire l'état RÉEL, jamais ce fichier :**

```bash
# Doit rendre 0 avant toute fusion. ⚠️ PAS `--limit 1` : un run `queued` n'apparaît
# pas en tête de liste, et `status == "completed"` couvre aussi `cancelled`.
gh run list --workflow=deploy-coolify.yml --limit 3 --json status   --jq '[.[]|select(.status=="in_progress" or .status=="queued")]|length'

# Complément, jamais substitut : la page peut être à jour alors que le run tourne encore.
curl -sI https://axion-ia.com/fr | grep -i x-axion-build-sha
```

La cause est structurelle (SSG de 17 629 routes), pas imputable à une PR : #947 était du
code serveur, 29 fichiers, aucune route nouvelle.

### 🕛 Depuis le 2026-12-13 : mise en ligne À CHAQUE FUSION sur `main`, PAR LOTS (#3640 ; `push` sur `main`, cron `3-59/10 * * * *` UTC en filet de secours, `workflow_dispatch` pour l'urgence) — décision de Will

**Pourquoi** : GitHub ne déclenche presque plus les `schedule` du dépôt (4 passages planifiés constatés sur ~490 attendus en une journée) ; le cron seul ne mettait plus rien en ligne. Le déclencheur `push` sur `main` est donc le déclencheur principal ; le cron reste un filet.

**Durée** : code en ligne ≈ 23 min après la fusion (Lighthouse, préchauffage et IndexNow suivent sans rien bloquer). Depuis le 2026-12-22, le build du lot suivant tourne pendant la mise en ligne du lot en cours.

**Règles de Will, tenues par `precheck` puis par l'étape `garde` du job `deploy`** (verrouillées par `tests/unit/ci/deploiement-a-heures-fixes.spec.ts` et `garde-avant-mise-en-ligne.spec.ts`) :

- **Un seul POST Coolify à la fois** : `deploy` et `deploy_worker` partagent le groupe `deploy-coolify` (`queue: max`, jamais annulé). Un passage planifié ou une relance est SAUTÉ si un run plus ancien est en cours (hors run dont le job `deploy` du site est terminé). Une fusion (`push`) passe : son build tourne pendant la mise en ligne en cours, son job `deploy` attend.
- **Un build en cours n'est jamais tué** : groupe `build-*` avec `cancel-in-progress: false`, sans `queue: max` (seul le dernier build ARRIVÉ en attente dans le groupe est gardé). Le lancement manuel a son groupe (suffixe `-manuel`) : une fusion ne l'évince pas.
- **`latest` n'est posé qu'à l'étape `garde`**, jamais au build. Cette étape, en série, lit la prod, saute le lot si elle sert déjà ce commit ou un plus récent, contrôle les migrations, puis retague `latest` sur `sha-<7 car>`. Lot sauté : pas de POST, de purge, de `warm`, d'`indexnow` ni de worker. `content-gen-seed.yml` ne part plus après une mise en ligne : lancement à la main seulement, car il écrit la base de production.
- **Aucune fusion perdue** : le job `relance` relance un passage (`relance=true`, mêmes contrôles) si `main` a avancé depuis le commit déployé (pas après un retour arrière forcé).
- **Version en ligne illisible** (`/fr` puis `/api/healthz`, 3 tours) : `push` et `relance` ÉCHOUENT au lieu de sauter la garde « une seule migration » ; le passage planifié est sauté ; sauf une fusion arrivée pendant un autre run : le build part et `garde` tranche. Ce refus ne condamne pas le commit : le passage planifié suivant le rejoue dès que le site répond ; 3 reprises au plus par commit. Déblocage immédiat (site vraiment en panne) : lancement manuel (sur demande de Will).
- Sauté aussi si la prod sert déjà `main`, ou si un passage (planifié ou à la fusion) a déjà échoué sur ce SHA.
- **Une seule migration par mise en ligne** : au-delà d'un dossier `prisma/migrations/*` nouveau entre la prod et le commit, échec avec alerte Telegram (à `precheck`, ou à `garde` si un run était en cours). Déblocage : fusionner par lots d'une migration, ou lancement manuel.
- **Lancement manuel** (`gh workflow run deploy-coolify.yml`, sur demande de Will) : passe `precheck` et la garde des migrations. Site en panne (en-tête `x-axion-build-sha` absent) ou comparaison GitHub illisible : il part quand même, et le résumé du run dit que les migrations ne sont pas contrôlées (les lancements automatiques, eux, échouent). Sur le commit déjà servi, il redéploie. Sur un commit plus ancien que la prod, il est sauté, sauf `-f forcer=true`.
- **Retour arrière forcé** (`forcer`) : le site seul. Le schéma ne recule pas, le worker est reconstruit depuis la tête de `main`, et le prochain passage automatique remet `main` en ligne : corriger ou annuler le commit sur `main` sans attendre. Deux procédures : par le workflow (`docs/runbooks/R10-coolify-deploy-fail.md`, « Rollback ») ou par le script, sans reconstruction (`docs/runbooks/retour-arriere-mise-en-ligne.md`).
- **Worker** : si un lot plus récent est déjà en ligne, le worker de l'ancien lot n'est pas redéployé (le message Telegram le dit) ; un contrat app↔worker doit tolérer deux versions sur deux lots.

Conséquences : fusionner à toute heure ; la mise en ligne part dès que la précédente est finie. Tout ce qui précède sur la famine et les créneaux fixes décrit les anciens régimes ; la durée du build (47-56 min en septembre, 17-24 min le 2026-10-17) et la fenêtre app/worker restent vraies à partir du lancement.

### Pipeline complet

1. Fusion sur `main` (filtrée par `precheck`), filet planifié ou `gh workflow run deploy-coolify.yml` → workflow `.github/workflows/deploy-coolify.yml`
2. **Job `build`** (⚠️ **17-24 min mesurés le 2026-10-17** ; 47-56 min en septembre — voir ci-dessus) :
   - Free disk space agressif (~75 GB free)
   - `docker build axionia/Dockerfile` avec build-args stubs
   - `docker push ghcr.io/will383842/axion-ia:{sha-XXXXXXX,main}` (jamais `latest`)
3. **Job `deploy`** (~30s à 28 min selon layers diff) :
   - étape `garde` (prod, migrations), puis `latest` retagué sur l'image du commit
   - POST Coolify `/api/v1/deploy`
   - Coolify build `Dockerfile.coolify-pull` (`FROM ghcr.io/...:latest`)
   - `docker pull` layers manquantes
   - Container restart + entrypoint `prisma migrate deploy` + healthcheck
4. **Job `purge`** : Cloudflare `purge_everything`
   - puis job `deploy_worker` : POST du worker seulement après `finished` du site et le retrait (D8b)
5. **Job `lhci`** : Lighthouse CI gate 5 URLs prod live

### 🔴 DEUX conteneurs, DEUX vitesses — le worker atterrit ~50 min AVANT l'app

Mesuré le 2026-09-04, en SSH, par deux sessions indépendamment, **sur le contenu et
pas seulement sur l'étiquette d'image** :

```
app    mqbmlz…-093012931326   SOURCE_COMMIT=c2de3f64d   → /app/server.js
worker oqj5ug…-093013729974   SOURCE_COMMIT=e349b02bd   → tsx src/server/queue/worker.ts
```

`e349b02bd` avait été fusionnée **trois minutes** plus tôt : son build GHCR démarrait à
peine. Les marqueurs de cette PR (`FENETRE_CONTACT_SUR_PLACE_JOURS`,
`DELAI_ANTI_DOUBLON_MS`, `libelleDelaiConvocation`) étaient bien présents dans
`/app/src/` du worker.

**La cause : les deux conteneurs ne se bâtissent pas de la même façon.**

| Conteneur           | Ce qu'il exécute                               | Comment il est bâti                | Délai après fusion |
| ------------------- | ---------------------------------------------- | ---------------------------------- | ------------------ |
| **app** `mqbmlz…`   | `server.js` (Next standalone)                  | image GHCR, GitHub Actions         | **47-56 min**      |
| **worker** `oqj5u…` | `node --import tsx src/server/queue/worker.ts` | Coolify, depuis les SOURCES **TS** | **~3 min**         |

Le worker n'a **pas de build** : il interprète le TypeScript. Coolify le reconstruit
en quelques minutes depuis le dépôt, sans attendre le SSG des 17 629 routes.

⛔ **LE RISQUE, ET IL N'EST ÉCRIT NULLE PART AILLEURS.** Il existe une fenêtre de
~50 min après chaque fusion pendant laquelle **le worker exécute du code PLUS RÉCENT
que l'app**. Tout contrat partagé entre les deux y est dissocié :

- une **valeur d'énumération** ajoutée côté app et lue par le worker (ou l'inverse) ;
- la **forme d'un payload de job** BullMQ — un job posé par l'ANCIENNE app et consommé
  par le NOUVEAU worker ;
- une **colonne fraîchement migrée** : l'entrypoint qui migre est celui de l'**app**,
  donc le worker peut tourner du code qui attend une colonne que la migration n'a pas
  encore posée.

✅ **Ce qui n'est PAS concerné** : une PR qui ne touche ni migration, ni énumération,
ni forme de job. Les trois PR du 2026-09-04 (#978, #980, #981) étaient dans ce cas —
le risque est réel mais il attend une PR qui change un contrat app↔worker. **Une telle
PR doit être écrite pour tolérer les deux versions en vol pendant une heure**, pas
seulement pour être juste une fois l'atterrissage terminé. En pratique : ajouter avant
de lire, ne jamais retirer une valeur dans la même PR que son dernier usage.

🔑 **Vérifier un atterrissage demande donc DEUX contrôles, et ils ne concordent jamais
pendant une heure :**

```bash
# app — l'en-tête est baké au build, donc fidèle au CONTENU
curl -sI https://axion-ia.com/fr | grep -i x-axion-build-sha

# worker — l'étiquette d'image peut mentir ; lire le CONTENU
ssh root@178.105.55.15 'docker ps --format "{{.Names}}\t{{.Image}}\t{{.Status}}"'
ssh root@178.105.55.15 'docker exec <worker> grep -rl "<marqueur de la PR>" /app/src'
```

⚠️ **Deux pièges de lecture :**

- L'**ancien conteneur d'app reste debout** quelques minutes après la bascule : un
  `grep <sha>` qui rend UNE ligne peut vouloir dire « à moitié déployé ». Repérer les
  conteneurs par leur préfixe — `mqbmlz…` porte `docker-entrypoint.sh`, `server.js` et
  `prisma-cli/` ; `oqj5ug…` porte `src/` et aucun `.next`.
- L'écart de **90 s** entre les deux bascules, mesuré le matin du 2026-09-04 et repris
  tel quel par trois sessions, était l'écart entre deux **redémarrages de conteneurs**
  — **pas** entre deux versions de code. Mesure juste, conclusion fausse.

### 🔄 D8b (2026-11-16) : par le workflow, le worker atterrit désormais APRÈS l'app

Le POST Coolify du worker n'est plus dans le job `deploy` : il part dans le job `deploy_worker`
(`needs: deploy`, seulement si le site a fini), après `finished` du site et après le retrait de
l'ancienne image. Par le workflow, le worker atterrit donc **après** l'app (de quelques minutes à
~35 min) : la fenêtre est **inversée**, nouvelle app + ancien worker. Si l'auto-déploiement Coolify
du worker est actif, une fusion le met encore à jour **avant** l'app (cf. section précédente) : les
deux sens restent possibles.

**RÈGLE SYMÉTRIQUE** : une PR qui change un contrat app↔worker doit tolérer les deux versions dans
les deux sens.

- le worker doit savoir lire une nouvelle tâche ou valeur d'énumération **avant** que l'app ne
  l'émette (PR séparée ou créneau précédent) ;
- toute nouvelle colonne est nullable ou porte une valeur par défaut ;
- ne jamais retirer une valeur dans la même PR que son dernier usage.

**Échec du worker après un site réussi** : `precheck` saute le créneau suivant (même SHA), donc rien
ne le relance seul. `notify` alerte sur Telegram (échec, annulation ou délai). Une seule réparation :
**« Redeploy » du worker dans Coolify**, quand aucun autre déploiement n'y tourne. Pas de
`gh run rerun --failed` : il relance tous les jobs en échec, donc parfois un POST du site hors créneau.
Le worker est reconstruit depuis la tête de `main` au moment du redéploiement.

Un worker en échec ne bloque pas le site suivant : ce risque (site neuf, worker ancien) existait déjà
avant le 2026-12-16. Ce qui change depuis : la **construction du passage N+1 chevauche le worker du
passage N**. Son POST du site attend la fin de ce worker (groupe `deploy-coolify`, `queue: max`).

**`gabaritRepli` (lot S3, chantier e-mails)** : tout **nouveau nom de gabarit** émis par l'application
porte dans sa charge `gabaritRepli`, le nom d'un gabarit **ancien et sûr** (ex. `"contact-confirmed"`).
Un worker S3 qui reçoit un nom qu'il ne connaît pas (`estGabaritConnu`) reporte le job de 10 min,
jusqu'à 9 fois (90 min, au-delà de la fenêtre de ~35 min), sans tentative comptée et journal « en
attente » ; au-delà, il rend le `gabaritRepli` s'il le connaît, sinon échoue franchement
(`UnrecoverableError`, motif « gabarit inconnu de ce worker » au journal). Un worker antérieur à S3
n'a pas ce repli : S3 doit être en ligne **avant** le premier émetteur d'un nouveau nom.
La charge d'un nouveau nom de gabarit doit aussi satisfaire le gabarit de repli : aucune validation
n'est faite, et un repli qui reçoit une charge incompatible rend des champs vides ou échoue après
5 tentatives. Un job reporté apparaît « bloqué en file » dans l'alarme de santé des e-mails pendant
la fenêtre de mise en ligne : c'est attendu.

**Exception écrite : `espace-client-invitation` et `espace-client-lien` (ADR 0086, lot L3) n'ont
jamais de `gabaritRepli`.** Ces e-mails ne portent qu'un lien d'accès personnel : aucun gabarit ancien
n'est juste, il partirait sans le lien. Un worker qui ne connaît pas ces noms reporte la tâche (9 fois
10 min), puis échoue franchement (`UnrecoverableError`, motif « gabarit inconnu de ce worker » au
journal, jamais la charge). Conséquences pour le lot L4, premier émetteur : il n'est fusionné qu'une
fois L3 en ligne sur le site **et** dans le contenu du worker (`grep` de `espace-client-invitation` dans
`/app/src`) ; il met en file avec `OPTIONS_TACHE_LIEN_ESPACE_CLIENT`
(`src/server/queue/options-lien-espace-client.ts` : rien n'est gardé dans la file, ni après succès, ni
après échec ; `removeOnFail: true` et jamais `{ age, count }`, que BullMQ appliquerait à **toute** la file
des échecs). **Ces deux e-mails ne se renvoient donc pas depuis la file** : le motif de l'échec reste dans
`EmailLog`, et l'on redemande un lien. Y compris si le worker est tué deux fois en pleine tâche : BullMQ
fait alors échouer la tâche sans rappeler le processeur, et l'événement `failed` du worker passe la ligne
« en attente » en échec, avec un motif fixe (`src/server/email/tache-espace-client-bloquee.ts`). Ils ne sont jamais garés dans « E-mails à valider » : la règle est
refusée à l'enregistrement, et `garerPourValidation` ne les écrit pas, même avec `exigerValidation`
(l'e-mail ne part alors pas). Un seul émetteur, éteint par `espace_client.actif` :
`src/server/espace-client/acces/liens.ts` ; `src/lib/email/__tests__/espace-client-aucun-emetteur.spec.ts`
rougit si un second apparaît.

#### Worker en mode image (le worker tire l'image bâtie par GitHub)

**Éteint** tant que l'application worker de Coolify lit `/Dockerfile.worker` et que la variable de dépôt
`WORKER_PAR_IMAGE` n'est pas posée : tout ce qui précède reste alors vrai. Allumé, Coolify lit
`/Dockerfile.worker-pull` et tire `ghcr.io/will383842/axion-ia:worker-latest`, posée après le site. Ce qui
change :

- le bouton « Redeploy » du worker relance **la dernière image mise en ligne**, plus la tête de `main` ;
- image absente pour un lot, « site illisible » ou « le site sert un autre commit » : `deploy_worker` échoue
  avant le POST et l'ancien worker reste en service. « Redeploy » ne répare pas ces cas : relancer le workflow de mise en ligne (lancement
  manuel, sur demande du fondateur) ;
- retour arrière forcé du site (`forcer`) : `worker-latest` n'est pas touchée, le worker ne recule pas.

**Bascule (accord du fondateur requis)** : `worker-latest` existe et correspond au commit en ligne, lecture
anonyme possible, deux lots de suite avec une image prête, aucune migration en attente. Dans cet ordre :

1. `coolify-worker-source-image.yml` en essai (`cible=pull`) ;
2. la variable de dépôt `WORKER_PAR_IMAGE=true`, **avant** le réglage Coolify : un lot sans image échoue
   alors avant le POST au lieu de relancer l'ancienne image dans un run vert ;
3. **aussitôt**, le même workflow avec `appliquer` et `confirmation=BASCULER` (il échoue si
   l'auto-déploiement du worker reste actif, le réglage étant alors déjà passé en « pull » : couper
   l'auto-déploiement, ou revenir avec `cible=source` ; s'il avertit « non exposé », vérifier dans Coolify).

Après la mise en ligne suivante : un seul conteneur worker, `healthy`, `AXION_IMAGE_SHA` égal au commit du
site, tâches traitées.

**Retour arrière (environ 6 min)** : le même workflow avec `cible=source`, retirer `WORKER_PAR_IMAGE`, puis
redéployer le worker : Coolify le rebâtit depuis `main`. `cible=source` **ne rétablit pas
l'auto-déploiement** du worker : le réactiver dans Coolify si on le veut. Ne jamais poser à la main une
ancienne étiquette `worker-sha-…` antérieure à la PR #2057 (voir « Worker d'e-mails »).

### Retour arrière du site, sur demande (R15)

`scripts/ops/retour-arriere.sh <SHA>` (essai à blanc ; `--appliquer` pour agir), procédure :
`docs/runbooks/retour-arriere-mise-en-ligne.md`. Refuse si une migration sépare les deux versions.

### ⛔ Worker d'e-mails : jamais de retour arrière sous la PR #2057 (réponses écrites à la main)

Depuis #2057, le worker envoie les réponses écrites à la main (`submission-reply`, `candidature-reponse`) sous un verrou Redis `verrou:envoi-reponse:<gabarit>:<replyId>` et pose un marqueur `envoye:envoi-reponse:<gabarit>:<replyId>` dès que le relais a accepté. Un worker plus ancien ne lit ni l'un ni l'autre et ne relit pas l'état de la ligne : il renvoie tout job qu'il reprend. Exemple : réponse partie, écriture `sent` en échec, job reporté de 60 s ; l'ancien worker le reprend et la personne reçoit l'e-mail deux fois.

**Interdit** : ramener le conteneur worker sur un commit antérieur à #2057, par quelque moyen que ce soit (retour arrière ou ancienne image dans Coolify, `git revert` de #2057 ou d'une fusion qui la contient, puis mise en ligne). Un incident du worker se corrige vers l'avant.

**Si un retour arrière est forcé malgré tout**, dans cet ordre, AVANT de démarrer l'ancien worker (et sans répondre à une demande ni cliquer « Réessayer » pendant l'opération) :

1. Mettre la file `emails` en pause (`new Queue("emails", { connection: getBullConnectionOrThrow() }).pause()`, fonction de `src/server/queue/connection.ts`, depuis le conteneur worker en place), arrêter le PROCESSUS du worker sans supprimer le conteneur, ou lancer un conteneur ponctuel de la même image pour les étapes 2 à 5 (elles demandent Node, Redis et la base : `node_modules/.bin/tsx -e '…'`), attendre 3 minutes (expiration des verrous BullMQ).
2. Lister les jobs `active`, `waiting`, `paused`, `delayed` et `prioritized` nommés `submission-reply` ou `candidature-reponse` (`queue.getJobs(["active","waiting","paused","delayed","prioritized"])`). Une file en pause range ses jobs en attente dans `paused` : sans ce nom, ils n'apparaissent pas.
3. Pour chacun : lire `payload.replyId`, la ligne (`submission_replies` ou `job_application_replies`) et, dans Redis, `envoye:envoi-reponse:<gabarit>:<replyId>` et `verrou:envoi-reponse:<gabarit>:<replyId>`.
4. Retirer de la file (`job.remove()`) tout job dont la ligne n'est ni `pending` ni `failed`, ou a `sent_at` rempli, ou a un `error_msg` qui commence par `[issue-inconnue]`, ou pour lequel l'une des deux clés existe. Noter ces `replyId` : un humain tranche chacun dans ZeptoMail (page « E-mails envoyés », bouton « ZeptoMail », onglet « Processed emails ») et renvoie à la main ce qui n'est pas parti, ou clique « Marquer comme envoyée » (réponse « issue inconnue » seulement) sur ce qui l'est.
5. Démarrer l'ancien worker, puis reprendre la file (`resume()`).

Au retour vers l'avant, rien à faire : le nouveau worker relit l'état de chaque ligne avant d'envoyer.

### 🔒 E-mails écrits à la main (`email-manuel`) : ordre d'allumage, arrêt, retour arrière

Éteint tant que `EMAIL_MANUEL_ACTIF` est absent. Détail, preuves et ligne du registre : `docs/rgpd/emails-manuels-console.md`. Avant l'étape 1 : la **règle des 23 h du worker** est codée (sinon un arrêt de plus de 24 h en plein envoi peut renvoyer l'e-mail). Chaque étape bloque la suivante :

1. Accord **écrit** du fondateur pour l'allumage.
2. Lots 1 à 6 en ligne, site **et** contenu du worker ; migration `20261226100000_emails_manuels_projet_origine` vérifiée en production.
3. Ligne `emails-manuels-console` importée **dans le registre complet** (seule, elle archiverait les autres) , après avoir complété personnes, finalité et base légale selon les fiches en ligne (#5044). **Condition** : `OPPOSITION_JETON_V2=true` et son secret `OPPOSITION_JETON_SECRET` sur le site **et** le worker, à relire dans les deux conteneurs.
4. `EMAIL_MANUEL_NOM_EXPEDITEUR` et `EMAIL_MANUEL_SIGNATURE` posés sur le site.
5. `EMAIL_MANUEL_ACTIF=true` sur le worker **puis** le site (site seul : tout envoi échoue).
6. Essai depuis une fiche de test vers une adresse du fondateur réservée aux essais, ajoutée à la liste blanche (sinon refus).
7. Clic sur le lien d'opposition reçu (vraie opposition), puis nouvel envoi : il doit être refusé.
8. Surveillance 48 h : aucun `en_file` de plus de 30 min.

**Arrêt** : retirer `EMAIL_MANUEL_ACTIF` du site puis du worker, redémarrer . Les tâches en file se closent en échec sans partir, **sauf envoi déjà commencé** (marqueur : « envoyé » ; verrou resté : « issue inconnue », report jusqu'à environ 30 min) : attendre que la file soit vide.

⛔ **Jamais de retour arrière du worker** sous ce gabarit non plus. Si c'est forcé : d'abord éteindre l'interrupteur, ensuite vider les tâches `email-manuel-*` (file en pause, 3 min d'attente avant de retirer une tâche `active`), laisser la veille clore les lignes restées `en_file` (un worker antérieur au lot 6 n'en a pas), et seulement après démarrer l'ancien worker.

### ⚠️ Un déploiement vert ne prouve PAS que le schéma a bougé

`scripts/docker-entrypoint.sh` lance `prisma migrate deploy` **en best-effort** : la
commande tourne dans un sous-shell `set +e`, avec un repli `npx prisma@5.22.0`, et **si
les deux échouent l'entrypoint logue un `WARNING` puis démarre Next.js quand même**. Le
`exec node server.js` final rend donc un code de sortie 0 à Coolify alors que la
migration n'est jamais passée.

Conséquence, et elle s'est déjà produite — incident du **2026-05-18**, raconté dans les
commentaires du `Dockerfile` (~l. 206 et 280) : des symlinks pnpm cassés empêchaient
`prisma migrate deploy` de s'exécuter, l'application tournait, et le **drift de schéma est
resté invisible jusqu'au crash de la console admin**, sur des requêtes portant des
colonnes absentes.

**Ce que chaque signal prouve, et ce qu'il ne prouve pas :**

| Signal                                         | Ce qu'il prouve                            | Ce qu'il ne prouve pas          |
| ---------------------------------------------- | ------------------------------------------ | ------------------------------- |
| Job `deploy` vert                              | Coolify a accepté la commande              | que le conteneur a démarré sain |
| `x-axion-build-sha` à jour                     | l'**image** est servie                     | que le **schéma** a bougé       |
| `[entrypoint] Migrations applied successfully` | la commande a réussi                       | —                               |
| `prisma migrate status`                        | le journal `_prisma_migrations` est à jour | —                               |

**Après tout atterrissage qui porte une migration, vérifier** (accès SSH VPS requis) :

```bash
# 1. Identifier le conteneur applicatif — l'image porte le SHA du commit.
#    ⚠️ Il y a DEUX conteneurs applicatifs ; un seul porte les lignes d'entrypoint.
ssh -o BatchMode=yes root@178.105.55.15 'docker ps --format "{{.Names}}\t{{.Image}}\t{{.Status}}"'

# 2. Ce que l'entrypoint a fait. Échec = « WARNING: prisma migrate deploy failed … AND npx ».
docker logs <conteneur> 2>&1 | grep entrypoint

# 3. Preuve par le schéma, lecture seule sur la vraie base de production.
docker exec <conteneur> /app/prisma-cli/node_modules/.bin/prisma migrate status \
  --schema=./prisma/schema.prisma
```

⚠️ `migrate status` lit la table `_prisma_migrations`. Sur une base dont le schéma a été
posé autrement (certaines bases de développement), elle annonce « N migrations non
appliquées » alors que toutes les tables sont là. En production c'est un non-sujet —
l'entrypoint migre depuis l'origine — mais si la réponse paraît absurde, c'est la piste.
La preuve dure reste l'existence de la colonne elle-même.

**Si la migration n'est pas passée**, le filet est documenté par l'entrypoint lui-même :

```bash
gh workflow run admin-emergency-migrate.yml -f action=migrate
```

### Modifs Coolify côté plateforme

- `build_pack` : `dockerfile` (inchangé)
- `dockerfile_location` : `/Dockerfile.coolify-pull` (set via API PATCH 2026-05-16)
- ⚠️ Si quelqu'un change `dockerfile_location` via Coolify UI → retour mode build local sur VPS → re-saturation disque CPX42. Surveiller.

## EN locale désactivé (2026-05-16) — procédure de re-enable

Le 2026-05-16, le locale EN a été désactivé suite à un bug pré-existant next-intl v4.11 / Next.js 16.2 (boucle 307 self-redirect sur les routes EN ayant un `pathnames` mapping FR≠EN). Le bug était masqué par CF Managed Challenge ; après désactivation du challenge, il est devenu visible.

**État actuel** :

- `routing.ts` déclare toujours `locales: ["fr", "en"]` + tous les `pathnames` mappings (rien retiré)
- Tous les messages EN (`messages/en.json`) restent en place
- Toutes les pages SSG continuent à pré-renderer en FR + EN
- Mais `src/proxy.ts` intercepte tout `/en/*` au runtime et émet un **301** vers l'équivalent FR via `mapEnToFr()` (cf. `src/lib/i18n/en-to-fr-redirect.ts`)

**Pour réactiver EN (quand le bug next-intl sera fixé)** :

1. Set env var Coolify `EN_LOCALE_ENABLED=true` (Application → Env vars → New → key `EN_LOCALE_ENABLED`, value `true`, scope RUN)
2. Restart container (Coolify → Restart)
3. ✅ EN re-actif. Vérifier `/en/about` → 200 (au lieu de 301 vers `/fr/a-propos`)
4. ⚠️ **Sitemap images EN** : `/sitemaps/images-en.xml` est gaté hors `sitemap-index.xml` tant que `EN_LOCALE_ENABLED !== "true"` (PR #243, pour ne pas déclarer d'URLs `/en/gallery/` qui 301→FR). Une fois EN réactivé, la route se repeuple et le gate le remet automatiquement dans l'index — **vérifier** que `/sitemaps/images-en.xml` réapparaît dans `sitemap-index.xml` et porte des `<image:loc>`, puis **resoumettre `/sitemap-index.xml` dans la Search Console** pour que Google découvre les variantes image EN.

**Si tu veux purger les EN URLs de Google Search Console** (recommandé après ≥4 semaines de 301) :

1. GSC → Indexing → Pages → filter par /en/\*
2. Mark as resolved (les 301 vers FR feront le boulot SEO long-terme)

**Si tu veux RETIRER complètement EN du code** (pas recommandé sauf décision définitive) :

1. `routing.ts` : `locales: ["fr"]`
2. Supprimer toutes les entrées `en:` dans `pathnames`
3. Supprimer `messages/en.json`
4. Retirer hreflang `en` des metadata (`src/lib/seo.ts`)
5. Retirer les sub-sitemaps EN de `app/sitemap.ts`
6. Retirer le proxy.ts redirect block

Effort de retrait complet : ~4-6 h. **Mieux vaut garder la toggle env-flag** sauf raison forte de simplifier le code.

### Bug pré-existant next-intl à fixer avant ré-activation

Le bug 307 self-loop apparaît quand :

- next-intl v4.11+ + Next.js 16.2+
- `localePrefix: "always"`
- Route a un `pathnames` mapping avec `fr ≠ en`
- Locale non-default (en) demandé

Symptôme : `/en/about` retourne `307 → /en/about` (loop infini) avec `x-middleware-rewrite: /en/a-propos` (la rewrite interne marche, mais Next émet aussi un 307 vers la même URL).

Fix probable : upgrade next-intl ou downgrade Next, OU patch custom dans le middleware. À investiguer en Sprint dédié quand re-activation EN devient prioritaire.

## Circuit visio et fusions (chantier « enregistrement des visios », 2026-09-29)

Le worker porte, depuis la PR 4 du chantier, le **balayage du dossier client** (file
`visio-balayage`, toutes les 5 minutes, allumé par `DOSSIER_BALAYAGE_ENABLED=true` sur le
worker seulement) ; les PR 5 et 6 y ajoutent le circuit de transcription et de compte rendu
(file `visio`). Ce que cela change pour une fusion :

- **Une fusion pendant une étape ne perd rien.** Le déploiement relance le worker ; au
  `SIGTERM`, il vide ses tâches en 25 s, et une étape interrompue repasse « à faire » **sans
  compter d'essai** (la reprise est dans l'état en base, pas dans Redis). Le balayage, lui,
  reprend au passage suivant : il ne tient aucun état en mémoire.
- **Mais une fusion inutile se voit.** Le panneau « État du circuit » de la console
  (onglet Rendez-vous) dit « étape en cours » quand une étape tourne : si c'est le cas, et
  que la fusion peut attendre, attendre évite de relancer une transcription pour rien.
- La fenêtre app/worker (~50 min) s'applique : le balayage n'utilise que des tables et des
  énumérations déjà posées par la migration du chantier (PR 2), et aucune forme de tâche
  BullMQ n'y porte de donnée du dossier (`{ tick }` seulement).

## Disque du VPS (axion-prod) : règles depuis l'audit du 14/11/2026

Le VPS (150 Go, aussi hôte du Studio) sature par PICS (mises en ligne rapprochées : images du site de 8,3 Go ; builds du Studio ; `/tmp` des sessions), pas par dérive. Détail : `_PLAN-DISQUE-VPS-2026-10-23/AUDIT-2026-11-14.md`, runbook `docs/runbooks/R20-disk-saturation.md`.

- **Jamais** `docker system prune`, `docker image prune -a`, `docker volume prune`, `--volumes` (efface les retours arrière `studio-*:precedente` et les volumes de conteneurs arrêtés : Plausible, sonde Postgres). Verrouillé par `src/server/ops/__tests__/disque-vps-aucune-purge-dangereuse.spec.ts` (seules exceptions : deux étapes sur un runner GitHub jetable, et le cache de build borné par `--keep-storage`). L'ancien workflow `disk-cleanup-prod.yml` et `scripts/ops/disk-cleanup.sh` sont supprimés.
- Ne touche jamais à : volumes, bases, sauvegardes, `cv-storage`, `f0-facecam`, `medias-reels`, `contenu-reel-hors-depot`, `avant-reconciliation-*`, images `studio-*`.
- **Les sessions (Claude ou autres) travaillent dans `/root/travaux-claude/<date>-<session>/`, jamais dans `/tmp`, et nettoient en partant** (après avoir archivé ce qui n'est pas dans git).
- Surveillance et ménage versionnés dans `scripts/vps/` (`surveiller-disque.sh` toutes les 10 min → Telegram « 🔧 Technique » ; `menage-tmp.sh` quotidien ; journald limité à 500 Mo) : voir `scripts/vps/README.md`, « Garde-fous disque ». Ils sont installés à la main par `installer-garde-fous-disque.sh` ; rien ne s'applique tout seul depuis le dépôt.
- **Anciennes images du site (D8)** : le job `deploy` attend d'abord que Coolify soit au repos : **tout** déploiement `in_progress` ou `queued` (toutes applications, le serveur porte aussi le Studio) compte comme occupé ; réponse API muette, vide, non-tableau ou illisible = occupé ; sortie 0 seulement si l'API a répondu un tableau JSON dont le compte vaut 0 (20 min max, échec avant tout POST). Après un déploiement `finished` et la purge Cloudflare, l'étape de retrait (best-effort, checkout `scripts/vps` lui aussi best-effort ; ignorée si le script est absent) refait ce même contrôle juste avant la connexion SSH, en boucle (relevé toutes les 30 s, jusqu'à 10 min : le worker n'est lancé qu'après ce job (D8b) ; la boucle protège des autres déploiements (Studio, workflows manuels) ; si plus aucun déploiement n'est actif dans ce délai le retrait a lieu, sinon il est ignoré avec un avertissement, sans rien retirer), puis lance `scripts/vps/retirer-anciennes-images-site.sh --appliquer`. Le script ne retire que les images `<APP_UUID>:*` dont la création est **antérieure** à celle de l'image du conteneur sain (une image en cours de déploiement n'est jamais candidate), garde l'image servie **+ la plus récente des précédentes non servies** (retour arrière Coolify, N=1), jamais `latest` ni l'image d'un conteneur, `rmi` sans `-f`, liste noire, verrou ; un retrait par référence dont l'image existe encore est journalisé « étiquette retirée, image gardée » et non compté. Verrouillé par `tests/unit/ci/deploiement-repos-et-retrait-image.spec.ts`. Essai à blanc serveur (`--essai`) obligatoire avant la première fusion.
- Les nettoyages Docker de Coolify (`force_docker_cleanup`) et le crontab Studio relèvent de la session Studio ; ClickHouse/Plausible (journaux, TTL) : lot à part.
