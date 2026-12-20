# Suivi de la PR #4233 : l'annonce « coordonnées dans votre espace » ne doit plus partir après une reprise

Décision de Will (20/12) : les coordonnées de l'entreprise ne sont que dans l'espace de l'apporteur, et elles sont retirées quand Axion-IA.com reprend la demande. Donc, après une reprise (ou une demande terminée), aucun e-mail ne doit annoncer à l'apporteur des coordonnées à consulter.
Pars de `origin/main` (si #4233 n'y est pas encore, de `origin/claude/coordonnees-espace-seulement`). Branche `claude/suivi-4233-annonce-reprise`. Voir `origin/verdict/corr-4233:RAPPORT.md` (« Non fait ») et `origin/verdict/relecture-4233-exactitude:VERDICT.md` point 2.
1. Au moment du départ de l'annonce (`relecture-au-depart`), relire l'état : si la demande est reprise ou terminée, ne pas envoyer l'annonce (ou envoyer la version sans mention des coordonnées si elle existe). Mettre à jour le test existant qui attendait l'ancien comportement, et en ajouter un.
2. Ne touche pas aux fichiers `_v10` (autre session). Relances aux entreprises : ÉTEINTES, n'y touche pas.
Tests ciblés, tsc, ESLint. PR en BROUILLON avec `gh` si tu peux, sinon pousse la branche. Rapport : `verdict/suivi-4233:RAPPORT.md` ; si refusé, ton compte rendu final suffit.
