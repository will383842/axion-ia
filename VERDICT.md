BON AVEC RÉSERVES

# Verdict Sonnet · PR #4098 « Calendrier propre aux demandes reçues »

**Tête relue : `d06d424b38`** (son seul commit, base `claude/garde-prolongation`). Angle : exactitude du calendrier et régressions.

## Contrôles lancés

`vitest` sur garde-demande, jours-ouvres-demandes, heures-ouvrees, jours-ouvres : 4 fichiers, 188 tests verts (dont le balayage de chaque jour de 2026 à 2030).

## Points demandés

| Point | Résultat |
| --- | --- |
| `src/lib/equipe/jours-ouvres.ts` non modifié | OUI (`git diff` vide). Le test ajouté fige que la Pentecôte reste fériée dans le calendrier général. |
| 24 ou 31/12 ouvré, avant 9 h → 11 h le jour même | OUI (jeudi 24/12/2026 08:59 → 11:00) |
| 24 ou 31/12, dès 9 h → 11 h le jour ouvré suivant | OUI (la fenêtre de 18 h est exclue par `estVeilleFermeeAMidi`) : 24/12 → lun 28/12, 31/12 → lun 04/01 |
| Prolongation du 23/12/2026 18 h | OUI → lundi 28/12/2026 18 h (24/12 fermé dès 12 h, 25/12 férié, week-end). Une fin à 11 h 59 le 23/12 donne bien le 24/12 11 h 59. |
| Changement d'heure | OUI : l'heure est reconstruite en heure murale de Paris (`fromParisLocalInput`), pas ajoutée en durée. |
| Autres appelants de `heures-ouvrees.ts` | Signature rétrocompatible (paramètre `calendrier` facultatif, comportement inchangé sans lui) ; un test fige l'équivalence sur 2026-2030. Aucun autre fichier de production modifié (7 fichiers dont 3 de tests). |
| Balayage 2026-2030 | OUI : limite toujours future et jamais dans un moment fermé ; prolongation toujours ouverte et strictement postérieure. |

## Mutations (une à la fois, remises ensuite ; arbre propre)

| Mutation | Résultat |
| --- | --- |
| M1 : fermeture des veilles 12 h → 13 h | 4 tests rouges ✔ |
| M2 : regex limitée au 24/12 (31/12 oublié) | 6 rouges ✔ |
| M3 : lundi de Pentecôte non retiré des fériés | 8 rouges ✔ |
| M4 : fenêtre de 18 h réautorisée le 24/12 et le 31/12 | 7 rouges ✔ |
| M5 : prolongation revenue au simple « jour ouvré suivant » | 4 rouges ✔ |
| M6 : `heureFermeture` du calendrier ignorée dans `heures-ouvrees` | 1 rouge ✔ |

Six mutations sur six détectées.

## Réserves

1. **[RÉSERVE] Deux calendriers coexistent tant que rien n'est branché.** `file-rappel.ts`, `etat-rappel.ts`, `fenetre-rappel.ts` et `affectation-demande-regles.ts` appellent encore `heures-ouvrees` / `jours-ouvres` sans `calendrierDemandes`. Pour une même demande reçue, la limite de l'offre (garde-demande) tiendra le lundi de Pentecôte pour travaillé et le 24/12 après-midi pour fermé, alors que la fenêtre de rappel le comptera l'inverse. Correctif : un second lot qui passe `calendrierDemandes` à ces appelants, ou une phrase dans la description disant que c'est volontaire et daté.
2. **[NOTE] `promesseClient`** : une limite à 11 h le 24/12 donne une promesse à 12 h pile (limite + 60 min), donc à la minute de la fermeture, non repoussée. Probablement voulu (la règle ne repousse que si la limite elle-même est dans le fermé) ; à confirmer.
3. **[NOTE]** `lundiDePentecote` s'appuie sur « le seul férié entre le 22/03 et le 26/04 » : juste tant que `joursFeriesFrance` ne gagne pas de férié local à cette période ; un test sur 2026-2030 le garde.

## Recommandation

Fusionnable ; traiter la réserve 1 avant de brancher.
