# Suivi de la PR #4213 (fusionnée ou en fusion) : nouvelle petite PR

Pars de `origin/main` (si #4213 n'y est pas encore, pars de `origin/claude/appel-avant-allumage`). Nouvelle branche `claude/suivi-4213-tests-verrou`. Verdict : `git show origin/verdict/relecture-4213-v2-global:VERDICT.md` (points 1 et 3).
1. Test Postgres (modèle : test « A4 · avenant de contrat validé pendant que la ligne est verrouillée » de `avenant-appel-postgres`) : un retrait, puis dans un 2e cas une résiliation en cours, posés pendant que la ligne de l'avenant est verrouillée ; attendu : refus « non éligible », ligne restée `propose`, aucune notification en file. Retirer la garde une fois, voir le test rougir, remettre.
2. `acceptation-appel.ts` : une seule heure pour la preuve, le texte rempli et la colonne `accepteAt` (prendre l'heure dans la transaction et l'utiliser partout), test.
Interrupteurs inchangés. Tests ciblés. Ouvre la PR en BROUILLON avec `gh` si tu peux ; sinon pousse la branche. Rapport : `verdict/suivi-4213:RAPPORT.md` ; si refusé, ton compte rendu final suffit.
