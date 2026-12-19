BON

# Verdict Sonnet · PR #4098 « calendrier propre aux demandes reçues », tête `4e9768e927`

**Tête relue : `4e9768e927`** (un commit, base `main` au point `fe3593c9ee`, remise à jour après la fusion de #4087 `47a78935e5`). Comparée à la tête précédente `d06d424b38` (base `claude/garde-prolongation`). PR non modifiée.

## Comparaison avant / après

- Sept fichiers touchés avant, sept après : mêmes noms (`garde-demande.ts`, `heures-ouvrees.ts`, `jours-ouvres-demandes.ts` et leurs quatre fichiers de tests).
- Contenu de chacun des sept fichiers à `d06d424b38` comparé à `4e9768e927` : **0 ligne de différence**. Rien de perdu, rien de nouveau.
- `src/lib/jours-ouvres.ts` : toujours non modifié (diff vide contre `main`).
- #4087 non annulé : `prolongationApresEssai`, `heureLimiteGarde`, `heureRappelAvant` et `promesseClient` sont toujours là ; les lignes retirées de `garde-demande.ts` sont exactement celles que le calendrier propre remplace (`estJourOuvre` général, `jourOuvreApres`, la fenêtre de 18 h sur les 24 et 31/12).
- La fusion de la tête avec `main` actuel est propre (sans conflit).

## Contrôles

| Contrôle                                                                                | Résultat                        |
| --------------------------------------------------------------------------------------- | ------------------------------- |
| vitest `src/lib/equipe`, `heures-ouvrees`, `jours-ouvres`, `src/server/equipe/demandes` | 114 fichiers, 1 408 tests verts |
| prettier (7 fichiers)                                                                   | vert                            |

## Mutations (une à la fois, remises ensuite ; arbre propre)

| Mutation                                 | Résultat    |
| ---------------------------------------- | ----------- |
| M1 : fermeture des veilles 12 h → 13 h   | 4 rouges ✔  |
| M2 : lundi de Pentecôte de nouveau férié | 8 rouges ✔  |
| M3 : 31/12 oublié                        | 6 rouges ✔  |
| M4 : limite du matin décalée             | 78 rouges ✔ |

## Réserves

Reprise de la réserve du verdict précédent : deux calendriers coexistent (`file-rappel.ts`, `etat-rappel.ts`, `fenetre-rappel.ts`, `affectation-demande-regles.ts` gardent l'ancien). La description le dit maintenant (« Deux calendriers, volontairement », second lot prévu) : **levée**. À traiter dans ce second lot, avant tout branchement. Les notes 2 et 3 du verdict précédent (`promesseClient` à 12 h pile ; Pentecôte déduite du seul férié du 23/03 au 26/04) restent des notes, sans changement.

## Verdict

**BON** : remise à jour sans perte, #4087 intact, tests verts. Aucune fusion, aucun passage en « prête ».
