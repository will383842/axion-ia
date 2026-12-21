# Verdict R1-CORR2 (PR #4313)

Branche `claude/r1-siren-avenant-commission`, commit « fix(apporteurs): garde registre avant les alertes, panne distincte, bornes à 90 jours ».

- A. Texte de l'alerte hebdomadaire (`controle-registre.ts`) : dit désormais que les nouvelles commissions et l'acceptation des avenants sont suspendues tant que l'entreprise est fermée sans justificatif récent.
- B. `passage-quotidien.ts` : la garde registre (apporteur direct) passe avant les alertes `apporteur_grille_inconnue` et `apporteur_commande_bloquee`. Placée après les sorties « deux apporteurs » et « à attribuer » (qui ne créent aucune commission et gardent leur alerte), donc juste avant l'alerte de grille. L'ordre registre puis même SIREN est inchangé.
- C. `avenant/acceptation.ts` : panne de lecture du registre renvoie `raison: "panne"` (même libellé neutre). Deux tests existants mis à jour (`acceptation.spec.ts`, `acceptation-2-11.spec.ts`).
- D. `registre-apporteur-actif.spec.ts` : 90 jours pile non bloqué, 90 jours + 1 ms bloqué, `verifieeAt` futur bloqué.

Vérifications : vitest ciblé (passage-commissions*, passage-rendez-vous, registre-apporteur-actif, controle-registre*, avenant acceptation*) 11 fichiers, 320 tests verts. Prettier et ESLint propres. `tsc --noEmit` (tas 10 Go) passé via le hook pre-commit. Aucun contournement de hook. Suite complète du dossier non rejouée (trop longue ici), la CI fait foi.
Note : PR #4313 non touchée (déjà ouverte).
