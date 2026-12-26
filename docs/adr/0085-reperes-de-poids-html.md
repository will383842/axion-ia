# ADR 0085 — Repères de poids HTML (mesure seule)

- **Statut** : **PROPOSÉ** — aucun budget décidé, aucune gate, aucune page modifiée. La décision revient à Will.
- **Date** : 2026-12-23
- **Référence** : ADR 0081 (causes, mesures « avant », lots L0 à L5) ; `scripts/ci/poids-html.mjs`.

## Contexte

Les budgets Web Vitals ne bornent pas le poids du HTML. L'ADR 0081 a mesuré des pages de 745 à 1 174 Ko, dont le CSS global servi deux fois (`<style>` et charge RSC) à cause de `experimental.inlineCss`. Comme le CSS précède la fin du `<head>`, il repousse aussi celle-ci, au-delà des 300 Ko que lisent les aperçus de lien WhatsApp sur une partie des pages.

Relevé du 2026-12-23 sur les 13 pages par défaut, rendu local avec la base stub (ADR 0026), pas la production : HTML de 958 à 1 229 Ko ; CSS en ligne de 344 à 431 Ko et sa copie dans la charge RSC de 380 à 476 Ko (certaines feuilles y figurent deux fois) ; fin du `<head>` de 349 à 366 Ko, **au-dessus de 300 Ko sur les 13 pages**. Sur l'accueil, le CSS en ligne est passé de 293 Ko (ADR 0081) à 431 Ko.

## Mesurer

`node scripts/ci/poids-html.mjs --base <serveur> [--json sortie.json] [chemins…]` : total, gzip, CSS en ligne, charge RSC (dont CSS), JSON-LD, fin du `<head>`, liens. Il ne bloque rien.

## Proposition

| Repère (décompressé)     | Plafond externe          | Info (60 %) | Alerte (80 %) |
| ------------------------ | ------------------------ | ----------- | ------------- |
| HTML d'une page          | 2 Mo (Googlebot)         | 1,2 Mo      | 1,6 Mo        |
| Octets jusqu'à `</head>` | 300 Ko (aperçu WhatsApp) | 180 Ko      | 240 Ko        |

- Le cliquet bloquant de l'ADR 0081 (lot L0 : mesure + 2 %, plafond 1,5 Mo, étape de Gate B) reste à décider et à brancher séparément.
- Pour repasser sous 300 Ko de `<head>` : le lot L1 de l'ADR 0081 (`inlineCss: false`, à mesurer), ou des balises méta placées avant le CSS en ligne. STOP & ASK : lot à risque de temps.

## Conséquences

Tant que rien n'est décidé, aucune CI ne change. Les statuts « info », « alerte » et « dépassé » du script sont des repères de lecture.
