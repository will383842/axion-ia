# Relecture Sonnet de deux petites PR

Tu ne pousses RIEN sur leurs branches.
1. **#4218** (`fix(apporteurs): restes R1 à R3 de l'avenant 2.11`) : compare à `git show origin/consignes/s3:CORR-4205-R123.md` et au verdict `origin/verdict/relecture-4205-reunie-b`. Le rendu 2.9 doit rester identique octet pour octet. Rejoue les contre-épreuves.
2. **#4219** (page provisoire enrichie) : compare à `git show origin/consignes/s3:PAGE-PROVISOIRE-ENRICHIE.md`. Lis `docs/charte/CHARTE-AXION-IA-COM.md`. Vérifie : aucun texte inventé sur la personne, aucun prix en dur, aucun interdit (« Grenoble », « Aucun gain garanti », image IA, faux avis), « Axion-IA.com » écrit en entier, aucun JavaScript client ajouté, accessibilité. **Fais des captures PNG** de la page provisoire (données de test seulement) à 390 px et 1280 px de large (Playwright ou rendu local), et pousse-les sur la branche de verdict dans `captures/`.
Joue tsc, eslint et tests touchés pour les deux.
Verdict dans `VERDICT.md` sur la branche neuve `verdict/relecture-4218-4219` : une ligne par PR en tête (`#4218 : BON / BON AVEC RÉSERVES / À CORRIGER`, idem #4219), puis les constats.
