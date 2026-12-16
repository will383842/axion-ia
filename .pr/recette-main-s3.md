# Recette par l'interface — origin/main (pages collaborateurs + espace apporteur)

- Base testée : `origin/main` @ `e56d5468` (2026-12-16). Branche : `verdict/recette-main-s3`. Aucun correctif de code, aucune PR.
- Méthode : Playwright (Chromium réel), 390 px et 1280 px ; Postgres 16 + Redis locaux, migrations appliquées, données FICTIVES (`@exemple.invalid`), aucun appel à la production, aucun e-mail réel (aucun SMTP, aucun worker d'e-mails).
- Dépôt public : aucune donnée réelle, aucun secret, aucun montant.

## État : VERSION PARTIELLE (mise en place de l'environnement terminée, scénarios en cours)

| Scénario            | Attendu                             | Obtenu                                                                                | Verdict |
| ------------------- | ----------------------------------- | ------------------------------------------------------------------------------------- | ------- |
| Environnement local | Postgres + Redis + migrations + app | Postgres 16 + pgvector, Redis 7, toutes les migrations appliquées, `pnpm dev` démarré | BON     |

(À compléter.)
