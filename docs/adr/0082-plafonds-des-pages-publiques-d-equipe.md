# ADR 0082 — Plafonds de poids des pages publiques d'équipe (prolonge l'ADR 0079)

- Statut : accepté (plan F1·F2·F3, lot L1 ; décision de Williams sur le principe « mesure + 5 Ko » du 04/12/2026, ADR 0079)
- Prolonge l'ADR 0079 : le même contrôle, `pnpm bundle:apporteur`, couvre désormais deux routes publiques en plus de `/apporteur…`.

## Contexte

Le plan F1·F2·F3 refait la page de Williams (`/fr/equipe/williams`), ajoute les hubs par type (`/fr/equipe/<hub>`) et une nouvelle page « Rejoindre l'équipe » (`/fr/devenir-commercial-ia`). Les deux premières passent par la route partagée `/[locale]/equipe/[slug]` ; la troisième par `/[locale]/devenir-commercial-ia`. Aucune gate ne mesure le First Load JS par route (AGENTS.md, « ce qui n'est mesuré par aucune gate ») : sans plafond posé AVANT les lots F, une page peut grossir sans que rien ne rougisse.

## Décision

1. `scripts/ci/verifie-plafonds-apporteur.mjs` contrôle une **liste de préfixes** (sans le segment `/[locale]`) : `/apporteur`, `/equipe/[slug]`, `/devenir-commercial-ia`. Une route correspond si elle égale le préfixe ou en est un descendant.
2. Chaque page de ces préfixes a un plafond = **poids mesuré + 5 Ko** (First Load JS gzippé, mêmes règles qu'ADR 0079 : `scripts/ci/mesure-poids-routes.mjs`, build `--experimental-build-mode compile`). Les lignes sont dans `scripts/ci/plafonds-poids-apporteur.json` ; la clé est la route telle que Next la nomme (`/[locale]/equipe/[slug]`).
3. Les plafonds sont posés sur l'état de `main` **avant** les lots F1, F2 et F3 : ils mesurent donc la page actuelle. Chaque lot F re-mesure sa route et ne dépasse ni son plafond ni la cible de 75 Ko gz par route. Si la mesure de `/[locale]/equipe/[slug]` dépasse déjà 75 Ko, **le lot L3 s'arrête et la question est posée à Williams** (plan, § 5) : ce plafond n'est pas une dérogation à la cible.
4. Un préfixe de plus = un ADR.

## Cliquet

Un plafond ne monte que par un ADR. Une nouvelle page sous l'un des trois préfixes doit ajouter sa ligne (mesure + 5 Ko), sinon `bundle:apporteur` rougit (« AUCUN plafond »). Inversement, une ligne dont la page n'est plus mesurée rougit aussi. Aucun contrôle existant n'est relâché : `size-limit` et `bundle:check` sont inchangés, le bucket public (265 Ko) reste la somme anti-croissance.

## Limite

Même limite que l'ADR 0079 : la mesure vient d'un build `compile`, la gate lit le build complet de Gate B ; les 5 Ko absorbent l'écart, sinon recaler par ADR après mesure. Les temps (LCP, INP, TBT) ne se lisent pas ici : ils se lisent sur le `lhci` post-déploiement, en médiane.

## Avenant ZA-W2 (2026-12-09) — le hub `/[locale]/equipe` a son plafond par page

L'audit ZA du 09/12/2026 (W2) a relevé que le hub `/[locale]/equipe` n'avait aucun plafond par page : seule la somme publique (cliquet anti-croissance) le regardait. `scripts/ci/verifie-plafonds-apporteur.mjs` contrôle désormais cette route en **correspondance exacte** (liste `EXACTES`), sans élargir le préfixe `/equipe` : les sous-routes `/equipe/retrait/…` restent hors périmètre. Plafond = mesure + 5 Ko, ligne `/[locale]/equipe` de `scripts/ci/plafonds-poids-apporteur.json`. Même cliquet que ci-dessus : le plafond ne monte que par un ADR, et la ligne rougit si la page n'est plus mesurée.
