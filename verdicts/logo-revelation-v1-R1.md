VERDICT A CORRIGER sha=2d892e18 (R1) : TÊTE CHANGÉE — origin/video/logo-revelation-v1 pointe sur 5cab1daf, pas 2d892e18 ; revue non faite sur le sha demandé.

TÊTE CHANGÉE.

- Tête réelle de la branche : `5cab1daf9b4517c350492ba5b25595ebf8d8e459` (« logo-revelation-v1 : correctif DeepSeek (essai 2), verifié par le job de contrôle »).
- `2d892e18` n'est pas un ancêtre de cette tête (`git merge-base --is-ancestor` : non).
- Diff stat observé sur la nouvelle tête (`origin/master...origin/video/logo-revelation-v1`) : 3 fichiers, +923 lignes
  - `src/briques/motion/logos-marques/revelation.ts` (+244)
  - `.../compositions/commune/logos/RevelationLogo.tsx` (+219)
  - `tests/briques/motion/logos-revelation.test.ts` (+460)
- Aucun fichier sous `.github/**`, `deploiement/**`, `outils/gardes/**` ni `scripts/echecs-connus.json` dans ce diff.
- Ni installation, ni tests, ni `tsc`, ni lecture du diff complet : la consigne impose la tête 2d892e18, la revue aurait porté sur un autre code. À relancer sur 5cab1daf (ou à refaire avec le bon sha).
