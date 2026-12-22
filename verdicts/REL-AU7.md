BON

PR #4539 (brouillon), branche `claude/au7-suites-au2`, tête relue `ed61bffd`.

- Verrou TVA : tenu. `organisme.ts` lit le régime par `regimeTvaDepuisConfig` ; une exonération saisie en configuration ne s'imprime plus. Tous les sites qui créent une pièce ou affichent la mention passent par le verrou.
- `tva.ts` : commentaires seuls, exacts par rapport au code (le rendu reproduit le régime reçu, le verrou est à la création).
- `commissions.ts` : `maintenant` passé à `cumulVigilanceCents` ; cumul et nouvelle commission lisent le même jour.
- Preuve : correctifs retirés un à un, les deux tests de la PR rougissent.
- Suite faite : `facturation.ts:409` passe `maintenant` ; test ajouté dans `tva-figee-par-piece.spec.ts`, rouge sans le correctif. `relecture-au-depart.ts` non touché.
- Tests : 837 fichiers vitest verts (apporteurs-reseau, legal, documents, financements, facturation), tsc 0 erreur, eslint et prettier verts. CI complète non jouée (brouillon).
- Non bloquant, déjà là avant : `alertes/evaluateur.ts:406` lit `regime_tva` sans le verrou ; avec une exonération saisie par erreur, l'alerte « n° de TVA manquant » ne sortirait pas. Aucun effet sur les pièces.
