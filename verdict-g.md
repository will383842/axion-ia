# Verdict G — relecture double (exactitude puis sécurité adversariale), 17/12

## seo/p-autonomie-12 — CORRIGEE (essais réels obligatoires avant toute consigne RA)

**Exactitude** : les six points de la fiche étaient faits (1df657664) : `persist-credentials: false`, plus de `GH_TOKEN` dans les deux étapes `claude -p`, l'agent commite en local, étape « Pousser » hors agent (`if: always()`, jamais `main`, `.github/`, `.claude/`, `prisma/migrations/`, `.env*`, `.secrets/` refusés, dépôt neuf, hooks et config neutralisés, pas de `--force`), `pull-requests: write` retiré, Verdict branché sur les sorties de la poussée ; bascule A → B → C et garde « A seulement » intactes ; `credit-api-verdict-par-run.spec.ts` vert.

**Sécurité : la fiche ne tenait pas son objectif.** Le runner GitHub donne `sudo` sans mot de passe et le groupe `docker` à l'utilisateur qui lance l'agent. Un agent détourné pouvait donc : lire la mémoire de Runner.Worker (jeton `contents: write` du job, clés A, B et C ; même technique que l'incident tj-actions de 2025) ; réécrire le fichier d'événement, d'où la poussée relisait la consigne (nom de branche « demandé » au choix de l'agent) ; laisser un processus vivant qui lisait l'env de l'étape de poussée (`/proc/<pid>/environ`, même utilisateur) ; remplacer `git` ou `jq` par sudo. Autres trous : nom de branche accepté par sous-chaîne (`seo/x-1` passait si la consigne citait `seo/x-12`) ; `git fetch` lancé par le runner DANS le dépôt de l'agent (config écrite par l'agent) ; cache pnpm sauvegardé depuis un magasin modifiable par l'agent puis restauré par `ci.yml`.

**Corrigé (27ee94a67)** : l'agent tourne sous `agent-claude` (aucun groupe, cron et at refusés), dans `/srv/agent/depot`, avec le `HOME` du runner en 700 (fichier d'événement, `RUNNER_TEMP`, scripts d'étapes et sorties de Claude hors de sa portée) ; les gardes (pas de sudo, pas d'accès au fichier d'événement, à docker ni à `RUNNER_TEMP`) sont vérifiées sous son identité avant tout lancement. `claude` passe par `sudo -u agent-claude` avec la seule clé Anthropic préservée. Tous ses processus sont tués (`kill -1` sous son identité, zombies ignorés) après chaque passe et avant la poussée. La poussée lit un `git bundle` produit sous l'identité de l'agent et relu dans un dépôt neuf. Le Verdict relit, lui aussi, dans un dépôt neuf. Le nom de branche doit être cité mot pour mot. Le cache pnpm est retiré. Simulé en local avec deux utilisateurs : processus survivants tués, fsmonitor et hooks de l'agent jamais exécutés, `.github` et `.env` refusés, sous-chaîne refusée, branche conforme poussée, fichier d'événement illisible pour l'agent. La spec passe de 11 à 18 tests ; elle rougit si `GH_TOKEN` revient (3 tests), sans `sudo -u`, avec le HOME ouvert, avec le cache pnpm ou avec la sous-chaîne.

**Reste** :

- **Non joué sur un vrai runner.** Le garde `ref == main` empêche tout essai depuis la branche. Les essais 1 et 2 du §3.9 se font après fusion, avant toute consigne RA. Deux points ne se vérifient qu'en vrai :
  - le `node_modules` déplacé (les raccourcis pnpm portent des `NODE_PATH` absolus, la résolution relative devrait suffire) ;
  - la traversée de `/opt/hostedtoolcache` par l'agent.

  Si l'un des deux casse, l'étape « Isoler » rougit avant tout lancement, ce qui ferme le risque sans fuite.

- Une passe 1 détournée peut planter des fichiers (`CLAUDE.md`, `.claude/settings.json`) que la passe 2 exécute avec la clé du compte suivant. C'est sans effet tant que `COMPTES_ROBOT_AUTORISES` ne cite que A.
- L'agent garde le réseau : il peut sortir sa propre clé.
- Le CONTENU de la branche n'est pas contrôlé. `package.json`, `scripts/ci/` ou la config vitest tourneront en CI, avec ses secrets, dès que le pilote ouvrira la PR : le pilote lit le diff avant d'ouvrir. `.gitmodules` et `.husky/` ne sont pas dans la liste interdite.
- Le mode MX reste obligatoire : `GITHUB_TOKEN` ne peut pas pousser `.github/workflows/**`.

**Non joué** : CI, tsc, build. 7 fichiers de `tests/unit/ci` sont rouges ici, tous liés au client Prisma non généré, et aucun ne touche ce workflow.

## seo/p-autonomie-4 — A REPRENDRE (corrections poussées)

**Conforme.**

- Schéma fermé `extraction-non-fiable/v1`.
- Les lecteurs R6, R11 et R12 n'ont que Read, Grep et Glob ; l'extracteur R13 est versionné.
- GARDE-FOUS § 4 bis est présent.
- `encadrerPourPrompt` échappe U+2028 et U+2029, ce qui confirme les corrections 2e6358387 et c37368057.
- La fusion de p-autonomie-3 est à jour.

Côté sécurité :

- la consigne lue par l'agent ne lui donne aucun droit de plus ;
- la poussée ne vise qu'au plus 3 branches `seo-equipe/<semaine>-*`, sans `--force` ni lien symbolique, avec la liste blanche lue sur main ;
- aucun jeton GitHub dans le job de l'agent, `~/.jq` neutralisé, sudo retiré avant l'agent.

**Corrigé (c31406348), testé** (tests rouges sans le correctif) :

- **Coût falsifiable.** L'agent pouvait remplacer la sortie brute ou ajouter une ligne de coût négatif. Désormais la sortie est relue par descripteur depuis un fichier sans nom, un coût négatif ou non numérique est ignoré, et sans ligne `result` le budget entier est compté.
- **Clé recopiée dans une branche.** La poussée refuse une branche dont les lignes ajoutées ou les métadonnées de commit contiennent une clé d'un compte ou le jeton de l'équipe, en clair, en base64 ou à l'envers, ou tout `sk-ant-`. Le contenu n'est jamais affiché.
- **Contrôle des liens symboliques.** `grep -q` avec pipefail pouvait rendre « aucun lien » ; c'est corrigé.
- **`plafonds-equipe.spec.ts`.** Les 2 tests rouges sont alignés : forme des constantes vérifiée, montant en clair refusé dans le workflow.

**Reste, bloquant avant allumage :**

- L'agent lit toujours les clés des autres comptes (`/proc/<parent>/environ`, même utilisateur). Le contrôle de contenu n'est qu'un filet : compression ou découpage passent. Le correctif sûr est un job par compte, ou l'agent sous un utilisateur dédié comme dans P-autonomie-12.
- **Nouveau (relecture G).** Le runner reste dans le groupe `docker` : `docker run -v /:/hote` rend root malgré le retrait de sudo, donc la mémoire de Runner.Worker et toutes les clés du job. À fermer en arrêtant docker avant l'agent, ou avec un utilisateur dédié hors du groupe.
- `api.anthropic.com` autorisé est une voie de sortie : l'outil web côté serveur peut emmener une clé.
- Le chef (Bash) lit encore le dossier résumé, avec les textes de tiers, sans passer par l'extracteur.
- L'extracteur garde Read.
- `src/app/*/page.tsx` couvre aussi les pages admin ; à resserrer dans P-autonomie-7.
- Montants miroirs dans `plafonds-equipe.ts` (déjà sur main).

**Non joué** : passage à blanc avec page piégée, tsc, build, pre-pr, CI. 9 tests rouges hors des fichiers touchés : client Prisma non généré, longueurs de méta, migrations.

---

Aucune PR ouverte, aucune migration ; package.json, src/proxy.ts et content-gen non touchés. Prettier, ESLint et tests ciblés verts sur les deux branches.
