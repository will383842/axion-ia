BON AVEC RÉSERVES

# Verdict Sonnet · PR #4040, commit `f05e6401`

**Commit relu : `f05e640161`** (« plus aucun numéro avant la prise, ville masquée, vrai test de rendu »). Angle : avant la prise, rien de personnel à l'écran ni dans l'export.

## Contrôles lancés

`vitest` sur les 3 fichiers de test du commit : 15 tests verts.

## Ce que j'ai vérifié

- **Source unique de l'écran et de l'export** : `lireAccesDemandesContact` alimente la page et la route d'export (même fonction, `plafond: null` pour l'export). Avant la prise (`masque` vrai) : entreprise, contact, téléphone, e-mail, **ville** et message valent `null`. La ville était le seul champ encore rendu avant ce commit : corrigé.
- **Page** : une demande masquée affiche seulement « Demande reçue le JJ/MM à H h MM » (heure de Paris) ; plus de numéro d'ordre (il glissait à chaque nouvelle demande) ; la liste de coordonnées n'est pas rendue.
- **Export** : le JSON ne contient pour une demande masquée que la date de réception, les drapeaux et les champs de rappel ; aucun champ nominatif non nul.
- Aucune ville ne passe plus par un chemin séparé (`d.ville` lu seulement hors masque).

## Mutations (une à la fois, remises ensuite ; arbre propre)

| Mutation | Résultat |
| --- | --- |
| M1 : ville non masquée dans la lecture | 3 tests rouges ✔ |
| M2 : message non masqué | 3 rouges ✔ |
| M3 : téléphone non masqué | 3 rouges ✔ |
| M5 : libellé avec numéro et ville | 4 rouges ✔ |
| **M4 : la page rend la liste de coordonnées même pour une demande masquée** | **15 / 15 verts : MUET** |

## Réserve

1. **[RÉSERVE] Le garde de la page n'est testé par aucun cas.** `d.masquee ? null : (<ul>…)` peut être retiré sans qu'un test rougisse : le test de rendu fournit des lignes dont les champs sont déjà `null`. Aujourd'hui la couche de données suffit (M1 à M3 la couvrent), donc aucun défaut réel ; mais si quelqu'un change la lecture, la page ne retient plus rien. Correctif : un cas de rendu qui passe `masquee: true` avec entreprise, téléphone, ville et message remplis et qui exige leur absence dans le HTML.
2. **[NOTE]** La date et l'heure de réception restent visibles avant la prise : voulu par le commit et conforme à la demande (« aucune coordonnée, ville ni message »).

## Recommandation

Fusionnable ; ajouter le cas de la réserve 1 de préférence dans la même PR.
