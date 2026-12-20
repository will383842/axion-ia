FAIT — tête 55745336f296cd1739aed1493219e0906615cbc1 (branche `claude/appel-avant-allumage`, PR #4213, brouillon)

## Corrigé
1. Parcours 29 : `garde_demandes: true` et en-tête aligné sur la règle « deux interrupteurs ».
2. `offreDejaPosee` : ne retient que `gardeJusquAt` ou les états `option`, `essai`, `contact`, `echue`, `close_autre`. Test Postgres du cas (reprise sans offre, réception éteinte, attribution par l'équipe : aucun e-mail « attribuée »), plus tests unitaires. Les essais Postgres d'attribution allument maintenant les deux interrupteurs (sinon l'e-mail « attribuée » ne part plus, par construction).
3. Courrier `apporteur-examen-appel-non-retenu` laissé tel quel ; le runbook `allumer-la-reception-appel.md` dit de vérifier le worker par son contenu avant d'allumer `equipe.console_appels`.
4. Rien à changer (à noter dans la description de la PR).
5. `acceptation-appel.ts` : éligibilité relue avec `tx` sous le verrou (statut, SIREN, retrait, résiliation) et `maintenantTx` écrit.
6-7. `FormulaireGesteAppel.tsx` : deux zones fixes (`status`, `alert`) toujours présentes ; `try/catch` autour de l'action, message « panne ».

## Joué (résultats réels)
- tsc : propre. ESLint et Prettier des fichiers touchés : propres (crochet de commit joué).
- Vitest, dossiers touchés (équipe/demandes, e-mail, admin apporteurs, apporteurs-reseau) : 773 fichiers verts, aucun rouge ; le passage a été coupé par le délai avant son résumé final.
- `tests/unit/ci` en entier + structure-document, rate-limit, limites-connexion-admin, délai-interne : 252 fichiers verts, 1 sauté (2 302 tests).
- Postgres, 15 fichiers `*appel*` : 327 tests verts après correction du test d'attribution.
- Garde retirée une fois : sans le filtre d'états, le nouveau test Postgres rougit ; remise, il passe.

## Non joué
- Parcours 29 Playwright : non rejoué (il demande un build complet et ~10 min). La correction est celle déjà essayée par la relecture (21 verts).
- Point d'attention : une attribution qui écrase l'état `option` par `attribuee`, réception éteinte, ne laisse plus de trace d'offre ; décidé ainsi par la consigne.
