# Consigne S3 : remettre la notice #4196 à jour sur main (routine 531)

Dépôt PUBLIC : aucun montant, secret, nom de personne ni détail de faille dans les commits ou le rapport.

Branche : `claude/notice-demandes-appel` (PR #4196, brouillon). Travaille SUR cette branche, pousse sur elle. Ne passe pas la PR en prête, ne fusionne rien.

1. `git fetch origin && git checkout claude/notice-demandes-appel && git merge origin/main` (pas de rebase). Résous les conflits en gardant tout ce que main apporte, et ajoute par-dessus les phrases de la notice.
2. Vérifie chaque phrase de la notice contre le code de main :
   - « votre besoin » avant la prise : main le montre désormais (`construire-appel.ts`, `besoinDepuisDetails`, sujet choisi par le client). La phrase devient VRAIE : garde-la, et mets à jour le test `src/content/__tests__/la-notice-dit-vrai-sur-les-demandes-des-pages.spec.ts` pour qu'il le prouve à partir du code de main.
   - « nom et ville de votre entreprise » à la prise : vérifie d'où vient la ville dans `lecture.ts` sur main. Si c'est la ville saisie par le client, écris « le nom de votre entreprise et la ville indiquée dans votre demande ».
   - Cinq ans : identiques au 7.2 du contrat 2.11 de main (`contrat-v2-11.ts`).
   - Aucune promesse de délai (pas de « 4 heures ») dans la notice ni dans les pages publiques que tu touches.
3. Écris toujours « Axion-IA.com » en entier. Jamais « Aucun gain garanti ».
4. Tests : `pnpm exec tsc --noEmit`, `pnpm exec vitest related --run` sur les fichiers touchés, `pnpm exec vitest run tests/unit/ci`, puis Prettier et ESLint sur les fichiers touchés. Tout doit être vert.
5. Commit, puis `git push origin claude/notice-demandes-appel`. Jamais `--no-verify`.
6. Rapport : pousse `RAPPORT.md` (tête finale, conflits, phrases et preuves, tests lancés) sur une branche `verdict/notice-4196-main` partie de main.
