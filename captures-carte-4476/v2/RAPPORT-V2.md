# Captures v2 de la carte de France, PR #4476

Prises le 22/12/2026 avec Chromium, sur un serveur local, avec les 22 personnes fictives de la page de démonstration.
Code : commit `53ce9b79`. Après les captures, une seule retouche : la carte **sans personne** montre maintenant le siège. Elle ne change pas les cartes photographiées ici.

## Verdict : les six défauts du premier rapport sont corrigés

| #   | Défaut                                                   | Verdict     | Correctif                                                                                                           | Preuve                                                                                                                                          |
| --- | -------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `/fr/journee-ia` : noms de villes énormes                | **Corrigé** | Les anciennes règles de la page sont retirées. La carte prend toute la largeur, comme sur l'accueil.                | Tous les noms mesurés à 12 px. `journee-ia-1440-vue-ensemble.png`                                                                               |
| 2   | `/fr/journee-ia` : légende et régions en crème sur crème | **Corrigé** | La carte porte son fond sombre et ses couleurs de texte.                                                            | Contraste mesuré : légende et régions 13,7 ; grands chiffres 5,8 ; régions présentes 7,3 (minimum AA : 4,5). `journee-ia-1440-vue-ensemble.png` |
| 3   | Tactile, réglage éteint : points absents, ronds vides    | **Corrigé** | Le point ne s'efface que s'il est remplacé par le bouton de la petite fiche.                                        | 15 points visibles et le siège sur les 3 pages, réglage éteint ou allumé. `*-390-vue-ensemble-reglage-eteint.png`                               |
| 4   | Tactile, réglage allumé : fiche écrasée et coupée        | **Corrigé** | Sur téléphone, feuille au bas de l'écran avec un bouton de fermeture. Au-delà, fiche de 214 px tenue dans la carte. | 27 ouvertures sur 27 entières dans l'écran (3 points × 3 pages × 3 largeurs). `*-fiche-*-reglage-allume.png`                                    |
| 5   | Siège recouvert                                          | **Corrigé** | Le siège ne bouge jamais et reste au-dessus. Une personne ou un groupe trop proche est décalé de quelques pixels.   | Zone à toucher du siège libre sur 9 points testés sur 9, dans les 45 vues mesurées. `*-vue-ensemble*.png`                                       |
| 6   | « personnes » et « rôles » se touchent à 390 px          | **Corrigé** | 16 px d'écart au minimum entre les colonnes.                                                                        | `*-390-vue-ensemble-*.png`                                                                                                                      |
| 6   | « + » zoome sur une zone vide                            | **Corrigé** | « + » se centre sur la zone visible qui a le plus de points.                                                        | `*-390-zoom-x2-*.png`, `*-390-zoom-x4-*.png`                                                                                                    |
| 6   | Étiquettes de groupes loin ou absentes                   | **Corrigé** | Le nom est collé à son groupe. Le groupe « +7 » est nommé. Le nombre d'un cercle est en son centre.                 | 0 chevauchement entre noms, 0 nom posé sur un point, dans les 45 vues. `accueil-1440-vue-ensemble.png`                                          |

## Corrigé en plus

- `/fr/equipe` sur téléphone : les groupes montraient un nombre à la place des personnes. Ils montrent les points, comme les autres pages.
- Fiche de l'accueil : mêmes fond et couleurs que sur les autres pages.
- Carte sans personne : la légende citait le siège, mais la carte ne le dessinait pas. Pas de capture ici ; un test le vérifie.

## Contrôles

- 45 vues mesurées : vue d'ensemble, ×2 et ×4, sur les 3 pages, à 1440 et 390 px (réglage éteint) et à 1440, 820 et 390 px (réglage allumé).
- Débordement horizontal : 0 px partout.
- Tests du zoom dans le navigateur (`carte-reference-zoom.spec.ts`) : 7 sur 7 sur Chromium, sur le commit `53ce9b79`.

## Les captures

`<page>-<largeur>-<vue>[-reglage-eteint|-reglage-allume].png`

- `vue-ensemble`, `zoom-x2`, `zoom-x4` (bouton « + » une fois, puis deux fois).
- `fiche-siege`, `fiche-est`, `fiche-ouest` : petite fiche ouverte, au survol à 1440 px, au doigt à 820 et 390 px.
- 1440 px sans suffixe : réglage éteint.

## Limites

- À 390 px, seul le siège est nommé à la vue d'ensemble : c'est prévu, les villes apparaissent en zoomant.
- Les titres et chiffres de l'accueil sont un peu moins gras que sur `/fr/journee-ia` : l'accueil ne charge pas la graisse la plus forte de la police. Cela concerne toute la page, pas la carte. Non modifié.
- Téléphone simulé par Chromium. Firefox, Safari et un vrai téléphone n'ont pas été testés.
- L'en-tête du site et le bandeau des cookies sont masqués sur les captures.
