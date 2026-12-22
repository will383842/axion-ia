# LOCAL-2D : verdict

**Fait** (commit 32e78aef0 sur `claude/local-tache`)
- Essai compté avant l'appel payant : brouillon « en cours » (essais + 1, nouvel essai à 7 jours) écrit juste avant l'appel. Écriture impossible : réservation libérée, aucun appel (issue `ecriture_refusee`). Le résultat reprend le même compteur (pas de double comptage).
- Aucune clé utilisable : l'essai compté d'avance est rendu (fiche d'avant restaurée, ou brouillon à 0 essai sans délai).
- `raisonDeNePasChercher` : brouillon à fiche illisible → `essais_epuises`.
- Branche morte `!appelParti` retirée (devenue inatteignable).

**Tests réels** : `vitest run src/server/equipe/fiche-departement` : 7 fichiers, 305 tests verts ; `tsc --noEmit` sans erreur sur le dossier. 5 tests nouveaux (plantage pendant l'appel, compteur non doublé, écriture « en cours » en échec / refusée, brouillon illisible) ; sur l'ancien code, 9 tests échouent (4 anciens adaptés + 5 nouveaux).

**Incertain** : le brouillon à 0 essai laissé par « clés indisponibles » sans fiche préalable est une ligne en base qui n'existait pas avant (sans effet sur la logique). Hooks de commit non rejoués hors du commit lui-même ; CI non observée.
