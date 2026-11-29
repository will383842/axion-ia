TÊTE CHANGÉE sha=5cab1daf (R1) : origin/video/rythme-contrat-effets-v1 pointe sur 2d892e18 (« correctif DeepSeek (essai 2) »), pas sur 5cab1daf ; aucun verdict OK/A CORRIGER rendu.

Constats :

- Tête réelle : 2d892e185efe49d7af42592ef478e49963677944 (parent 5f7f412d).
- 5cab1daf n'est contenu que dans origin/video/logo-revelation-v1, pas dans la branche demandée.
- Diff vu (3 fichiers, +533) : src/briques/rythme-video/correspondances.ts, src/briques/rythme-video/effets/contrat.ts, tests/briques/rythme-video/contrat-effets.test.ts. Rien sous .github/, deploiement/, outils/gardes/ ni scripts/echecs-connus.json.
- Tests, tsc et mutations NON lancés : un verdict sur un autre sha n'aurait pas de valeur. Relancer le relecteur avec le bon sha, ou confirmer que 2d892e18 est la nouvelle tête attendue.
