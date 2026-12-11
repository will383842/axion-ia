# Rapport 1 : goulots de la CI de pull request (`.github/workflows/ci.yml`)

Périmètre : `.github/workflows/ci.yml` (jobs, tranches, couverture, E2E, caches, chemin critique, portée).
Données : `_analyse-goulots/donnees/` (mesures du 02/12 00:01 au 11/12 18:00 UTC, soit **9,75 jours**).
Aucun fichier existant n'a été modifié. Aucun workflow n'a été changé.

Légende : **[M]** = MESURÉ (chiffre calculé sur les fichiers de données) ; **[S]** = SUPPOSÉ (estimation, modèle ou extrapolation, à vérifier).

Deux unités, à ne pas mélanger :

- **min-machine** : minutes de runner consommées. Le dépôt est public, donc elles sont gratuites, mais elles occupent les **40 places** de jobs simultanés du compte : c'est ce qui crée la file.
- **min de délai** : minutes qu'une PR attend de plus avant son verdict. C'est le temps que perd le propriétaire.

---

## 1. Les 5 plus gros goulots (classés par minutes perdues par jour)

| #   | Goulot                                                                              | Perte par jour                                                             | Preuve principale                                                                                                       |
| --- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1   | Runs de PR annulés parce qu'un nouveau commit arrive pendant la CI                  | **~3 950 à 4 200 min-machine** [S, borne haute] ; 87 runs annulés/jour [M] | 848 runs de PR annulés et remplacés en 9,75 j [M] ; 504 d'entre eux après ≥ 6 min de travail [M]                        |
| 2   | Le build de Gate B est passé EN SÉRIE devant les tranches E2E (audit C1 du 10/12)   | **~840 min de délai** [S, extrapolé de 3 runs]                             | durée murale médiane 29,5 min avant (47 runs) [M] contre 34,3 / 35,9 / 42,2 min sur les 3 runs mesurés après [M]        |
| 3   | Gate D (et Gate A) tournent sur CHAQUE run, y compris brouillons et runs annulés    | **~980 min-machine** pour Gate D [M×M] (Gate A : ~1 140, mais exigée)      | 408 runs de CI/jour [M] × 2,4 min médiane Gate D (jobstats) [M]                                                         |
| 4   | Tranche E2E 1 plus lente que la 2, et « Parcours 19 » joué dans LES DEUX tranches   | **~500 min de délai** [M×M] + quelques min-machine par run [S]             | écart tranche 1 − tranche 2 : médiane 3,8 min sur 47 runs [M] ; `ci.yml:1624-1649` sans condition de tranche [M]        |
| 5   | File d'attente des runners (plafond de 40 jobs) : conséquence des goulots 1, 3 et 4 | **~450 min de délai** [M×M]                                                | attente avant tranche E2E : moyenne 3,4 min, p75 4,6, p90 14,8 min (54 runs) [M] ; jusqu'à 40 runs de CI simultanés [M] |

Calculs (scripts Python sur `runs.tsv` et `jobs.tsv`) :

- « remplacé » = run annulé alors qu'un run plus récent du même événement et de la même branche a été créé avant (ou 30 s après) sa fin.
- Goulot 1, min-machine : profil de consommation d'un run complet (médiane de 51 runs complets de `jobs.tsv` : 12 min-machine à 2 min, 33,6 à 6 min, 53,6 à 10 min, 82,8 à 20 min, 92,9 à 30 min), appliqué à la durée de chaque run annulé. Borne haute, car le modèle suppose que les jobs ont démarré sans file.
- Goulots 2, 4, 5 : × **131,6 runs de PR complets verts par jour** (runs `success` de plus de 10 min) [M].

---

## 2. Causes racines

### Goulot 1 : annulations (34 % des runs)

Ce qui est mesuré sur les 1 350 runs annulés (`runs.tsv`) :

| Origine de l'annulation                                         | Runs | Durée médiane avant annulation | Total mural |
| --------------------------------------------------------------- | ---- | ------------------------------ | ----------- |
| PR : remplacé par un run plus récent (nouveau push)             | 848  | 8,0 min                        | 197,5 h     |
| Push sur `main` : remplacé par la fusion suivante               | 323  | 0,3 min                        | 6,8 h       |
| PR : autre (coupe-circuit Gate A rouge, ou annulation manuelle) | 152  | 4,3 min                        | 18,6 h      |
| PR : relance (tentative ≥ 2) annulée                            | 20   | 6,9 min                        | 2,5 h       |
| Déclenchement manuel                                            | 7    | —                              | 2,7 h       |

**Est-ce du gaspillage ou normal ?** Les deux, à des endroits différents :

- **L'annulation elle-même est normale et utile.** `ci.yml:102-107` (`cancel-in-progress: true`, groupe par événement et par branche) : quand un nouveau commit arrive, le résultat de l'ancien ne sert plus à rien. Ne pas l'annuler gaspillerait davantage.
- **Les 323 annulations de `push` sur `main` ne coûtent presque rien** (0,3 min médiane). Elles viennent du rythme des fusions : écart médian entre deux pushes sur `main` = 6,0 min, et 43 % des écarts font moins de 4 min [M]. Effet de bord : un commit de `main` sur deux n'a pas son propre passage de Gate A/D, mais le suivant contrôle l'état cumulé. Acceptable.
- **Les 152 « autres » sont probablement surtout le coupe-circuit** [S, les données ne disent pas qui a annulé] (`ci.yml:459-473`), qui est voulu : il arrête un run dont Gate A est rouge. Ce n'est pas du gaspillage.
- **Le vrai gaspillage est en amont : on pousse sur une PR déjà « prête ».** 504 runs ont été annulés après ≥ 6 min, c'est-à-dire après le départ des jobs lourds (un brouillon dure 3,8 min médiane [M]). Une branche de PR a en moyenne **3,48 runs** (médiane 3, p90 7, max 21) sur 917 branches [M]. La règle « une PR en brouillon, une seule passe en prête » (`ci.yml:62-67`, AGENTS.md) n'est donc pas tenue par une partie des sessions. Cause : rien ne l'impose techniquement ; c'est une discipline écrite.

Observation liée : **215 runs ont été relancés à la main** (tentative ≥ 2) [M], dont 116 sont devenus verts [M]. Un rouge qui devient vert sans changement de code ressemble à de l'instabilité (tests fragiles, réseau) [S]. Les données ne disent pas quel job avait échoué la première fois.

### Goulot 2 : le build en série devant l'E2E

`ci.yml:709-1046` (job `gate-b-build`) puis `ci.yml:1070` (`needs: [portee, gate-b-build]`). Avant le 10/12, chaque tranche construisait elle-même, en parallèle de l'autre. Désormais :

- chemin critique = Portée (0,3 min) → **Build (8,9 / 12,6 / 11,4 min)** → tranche 1 (24,9 / 22,9 / 26,4 min) [M, runs 48498158515, 48490780852, 48521066084] ;
- les tranches n'ont maigri que de ~3 min (médiane tranche 1 avant : 27,9 min, build compris, jobstats [M]), car elles refont toujours l'installation, Playwright `--with-deps`, Poppler, la migration et le semis de Postgres, et doivent en plus télécharger et décompresser l'archive (`ci.yml:1369-1385`) ;
- résultat : **+6,4 min** de durée murale médiane par run complet (35,9 contre 29,5) [M, n=3 seulement], et pas de gain machine visible (114,9 min-machine médiane contre 97,9) [M, n=3].

Le commentaire `ci.yml:704-707` prévoyait de juger C1 sur « archive + téléversement + 2 × restauration ≥ durée du build ». Ce critère compte les **minutes-machine**, pas le **délai** : il peut valider C1 alors que chaque PR attend 6 min de plus.

⚠️ Trois runs seulement : à confirmer sur 10 à 20 runs avant de trancher.

### Goulot 3 : Gate D et Gate A sur tous les runs

- `ci.yml:1996-2011` : Gate D n'a **aucune condition `if:`** [M]. Elle tourne sur brouillon, sur push, sur chaque run ensuite annulé, quel que soit le diff : 2,4 min médiane, p90 2,7 (jobstats) [M], soit ~980 min-machine/jour.
- Une grande partie des PR ne touche ni `prisma/`, ni `tests/integration/`, ni le code serveur [S, la liste des fichiers par PR n'est pas dans les données].
- Gate A (`ci.yml:225-451`, 2,8 min médiane [M]) est un contexte exigé et rapide : la garder telle quelle.

### Goulot 4 : tranches déséquilibrées, Parcours 19 en double

- `ci.yml:1602` : `--shard=${{ matrix.tranche }}/2`. Le découpage suit l'ordre des fichiers ; la tranche 1 est plus lourde : 27,9 contre 21,5 min médiane (jobstats) [M], écart médian 3,8 min par run (47 runs) [M], 6,9 à 7,4 min sur les runs récents [M].
- `ci.yml:1624-1649` : l'étape « Parcours 19 » démarre un **second serveur** (`PORT=3001 pnpm start`, attente jusqu'à 180 s) et joue 2 specs. Sa condition est `${{ !cancelled() }}` seulement : elle tourne **dans les deux tranches**, donc deux fois par run [M]. Sa durée n'est pas dans les données (granularité job) [S : 2 à 4 min].
- `playwright.config.ts:13` : `retries: isCI ? 2 : 0`. Un test fragile peut tripler son temps sans rougir [S, non mesurable ici].
- Passer à 3 tranches est bloqué par une dépendance d'ordre documentée (`ci.yml:673-683` : serveur « froid » sur `/fr/formations*`).

### Goulot 5 : la file d'attente

- Un run complet lance jusqu'à 7 jobs en même temps (Portée, Gate A, Gate D, 3 morceaux de couverture, build) puis 5 (2 tranches + 3 morceaux) [M, chronologies de `jobs.tsv`]. Avec 40 places, **5 à 6 PR prêtes en même temps suffisent à saturer**.
- Le LISEZ-MOI mesure ≥ 8 runs simultanés 19 % du temps ; jusqu'à 40 runs simultanés [M, recalculé].
- La file n'a pas de cause propre : elle additionne les goulots 1, 3 et 4.

### Pourquoi « Gate A · couverture » a 29 échecs sur 90 et « Gate B · per-PR » 23 sur 90

**Ce ne sont presque pas des tests rouges. Ce sont des brouillons, rouges par construction.** Détail run par run (`jobs.tsv`) :

| Cas                                                                                      | Couverture | Gate B per-PR |
| ---------------------------------------------------------------------------------------- | ---------- | ------------- |
| Brouillon : morceaux/tranches **sautés**, verdict rouge en ~5 s (« Refus en brouillon ») | **22**     | **22**        |
| Vrai échec d'un morceau Vitest (PR prête)                                                | 6          | —             |
| Vrai échec d'une tranche E2E                                                             | —          | 1             |
| Déclenchement manuel, morceau 3/3 rouge                                                  | 1          | —             |
| **Total**                                                                                | **29**     | **23**        |

- La cause est voulue : `ci.yml:591-593` et `ci.yml:1762-1764` rendent le verdict ROUGE en brouillon, pour qu'un contexte exigé ne soit jamais `skipped` (= vert pour GitHub) (`ci.yml:35-42`).
- Signe concordant : le verdict d'un brouillon dure 0,05 à 0,13 min [M], contre ~1,5 à 2 min pour une vraie fusion de couverture.
- **Vrai taux d'échec** sur l'échantillon : couverture 7 sur les 55 runs où les morceaux ont tourné (≈ 13 %), Gate B 1 sur les 54 runs où les tranches ont tourné (≈ 2 %) [M].
- Conséquence sur les chiffres globaux : sur 879 runs de PR « failure », **470 durent moins de 6 min** [M] : brouillons ou Gate A rouge, pas des tests longs. Les « 912 rouges » surestiment donc beaucoup les vraies cassures.

---

## 3. Correctifs proposés (rien n'est appliqué)

| #   | Correctif                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Fichier : ligne                                        | Gain estimé / jour                                                         | Effort                                    | Risque       | Ce qui pourrait casser                                                                                                                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A   | Ne jouer « Parcours 19 » que dans la tranche 2 (la plus légère). Garder `if: ${{ !cancelled() }}` tel quel et ajouter en tête du `run:` : `[ "${{ matrix.tranche }}" = "2" ] \|\| { echo "Parcours 19 : tranche 2 seulement"; exit 0; }`                                                                                                                                                                                                                            | `ci.yml:1625-1640`                                     | 2-4 min de délai × 131 runs = **~260-520 min** [S] + autant en min-machine | 15 min                                    | faible       | La garde `tests/unit/ci/gate-b-a-ses-services.spec.ts:182` exige la forme littérale `${{ !cancelled() }}` : la modifier dans le `if:` la ferait rougir, d'où la garde dans le script. Si la tranche 2 est annulée, Parcours 19 ne joue pas (comme aujourd'hui pour elle). |
| B   | Rendre au build sa place hors du chemin critique. **Option 1** (simple) : appliquer le retour arrière de C1 prévu `ci.yml:704-707`, en jugeant sur le DÉLAI (durée murale), pas seulement sur les min-machine. **Option 2** : retirer `gate-b-build` du `needs` des tranches (`ci.yml:1070`) ; les tranches font installation, Playwright, Postgres, semis pendant le build, puis attendent l'archive (boucle `gh api .../actions/runs/<id>/artifacts`, 20 min max) | `ci.yml:709-1046`, `1070`, `1369-1385`                 | **~840 min de délai** [S, n=3]                                             | Option 1 : 1 h ; Option 2 : ½ journée     | moyen        | Option 1 : +8 min-machine par run (2 builds). Option 2 : l'archive v4 doit être téléchargeable avant la fin du run [S, à tester] ; si l'attente expire, la tranche doit rougir franchement (jamais un Playwright sur un `.next` vide, incident du 2026-08-21).            |
| C   | Discipline de push rendue visible : ajouter au job `portee` un AVERTISSEMENT (`::warning::`, non bloquant) quand le run est le N-ième d'une PR déjà prête (`gh run list --branch … --event pull_request`), et rappeler `pnpm pre-pr` avant `gh pr ready`. Côté sessions : ne pousser qu'une fois la PR prête                                                                                                                                                        | `ci.yml:172-223` (job `portee`) ; consignes de session | si les runs par PR passent de 3,48 à ~2 : **~1 500-2 500 min-machine** [S] | 1 h (avertissement) ; le reste est humain | faible       | Rien côté verdict (avertissement seul). Le job `portee` a besoin de `actions: read`. Une annulation ne se supprime pas : c'est le push qui doit disparaître.                                                                                                              |
| D   | Sauter le TRAVAIL de Gate D quand le diff ne touche ni `prisma/**`, ni `tests/integration/**`, ni `src/server/**`, ni `scripts/ci/**`, ni `.github/**`, ni `package.json` / `pnpm-lock.yaml`. Nouvelle sortie `db` du job `portee` (même principe « en cas de doute, tout tourne ») ; Gate D prend `needs: portee` et chaque étape un `if:` ; le job reste VERT sous son nom                                                                                        | `ci.yml:172-223` (sortie), `ci.yml:1996-2295` (étapes) | ~50 % de 980 = **~500 min-machine** [S]                                    | 2 h                                       | moyen        | Un test d'intégration qui dépend d'un fichier hors liste ne tourne plus sur la PR (il tourne encore sur `push` et `schedule`). Il faut une garde sur la liste, comme `portee-ne-saute-jamais-du-code.spec.ts`. `needs: portee` retarde Gate D de ~20 s.                   |
| E   | Équilibrer l'E2E puis passer à 3 tranches : ajouter une étape de chauffe (`curl` des pages `/fr/formations*`, `/fr/catalogue`, `/fr/audit` après le démarrage du serveur) pour lever la dépendance d'ordre, puis `tranche: [1, 2, 3]` et `--shard=…/3`                                                                                                                                                                                                              | `ci.yml:1095`, `1602`, + nouvelle étape avant `1490`   | tranche la plus longue ~24 → ~16 min : **~1 000 min de délai** [S]         | 1 journée (dont mesures)                  | moyen à haut | Les 131 audits `qualiopi/public-routes` peuvent ré-échouer sur serveur froid (`ci.yml:673-683`) ; +1 job par run dans la file (≈ +20 min-machine par run).                                                                                                                |
| F   | (Option) Couverture en 2 morceaux au lieu de 3 : le chemin couverture (19,8 min médiane [M]) est loin sous Gate B (28-36 min [M]). Un morceau de moins = une place de file et une installation (pnpm + Prisma + apt Poppler/zbar) de moins par run                                                                                                                                                                                                                  | `ci.yml:541`, `566`, `633`                             | ~3 min-machine × 131 = **~400 min-machine** + 1 place de file par run [S]  | 30 min                                    | faible       | Morceaux de ~22-24 min pour un plafond de 30 (`ci.yml:525`) : marge plus courte ; garde « exactement trois rapports » `ci.yml:629-643` à adapter ; `la-suite-vitest-tourne-une-fois` à relire.                                                                            |

À **ne pas** refaire : le cache Playwright et le cache webpack (essayés et retirés, gain mesuré nul : AGENTS.md, section « CI : brouillon »). Les installations répétées (9 `pnpm install`, 8 `prisma generate` par run complet) ne sont pas un goulot de délai : `ci.yml:663-664` mesure « installation pnpm, client Prisma, navigateurs Playwright et semis : < 1 min à eux tous ».

---

## 4. Ordre conseillé

1. **A (Parcours 19 en tranche 2)** : 15 minutes, risque faible, gain immédiat sur le job le plus long du chemin critique.
2. **Mesurer C1 sur 10 à 20 runs prêts** (durée murale du run, pas seulement l'archive), puis **B option 1** si l'écart de +6 min se confirme. C'est le plus gros gain de délai pour une heure de travail.
3. **C (avertissement + discipline de push)** : c'est le premier poste en min-machine. Il ne se règle que si les sessions poussent moins souvent après « prête ».
4. **D (Gate D selon le diff)** : libère des places de file, aucun effet sur le délai d'une PR seule.
5. **E (3 tranches avec chauffe)** puis **F** : gros gain possible, mais à mesurer d'abord ; à faire une fois A et B stabilisés, pour ne pas mêler les effets.

Avant chaque étape : relire les gardes de `tests/unit/ci/` qui citent le job touché (au moins `gate-b-a-ses-services.spec.ts`, `brouillon-sans-ci-lourde.spec.ts`, `portee-ne-saute-jamais-du-code.spec.ts`, `coupe-circuit-ne-rend-jamais-vert.spec.ts`, `la-suite-vitest-tourne-une-fois`).

## Limites de cette analyse

- `jobs.tsv` est un échantillon de 90 runs **sans aucun run annulé** et avec seulement **3 runs** après la séparation du build (C1) : les chiffres du goulot 2 sont fragiles.
- Pas de durée par étape (seulement par job) : Parcours 19, installations et semis ne sont pas chiffrés directement.
- Pas de liste de fichiers par PR : la part de PR éligibles au saut de Gate D (D) est supposée.
- Les « min-machine » des runs annulés viennent d'un modèle (profil médian des runs complets) : borne haute, car il ignore l'attente en file.
