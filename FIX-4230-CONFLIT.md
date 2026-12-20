# FIX-4230-CONFLIT : une poussée sur la branche de #4230

PR=4230, BRANCHE=claude/repli-axion-sans-apporteur (tête e3920277).

## Situation
Après ta dernière poussée, main a reçu #4282 (« Allumage /contact v2027 : formulaire à 3 champs », session PC 1), #4240 et #4216. La PR est maintenant en CONFLIT dans `src/features/unified-contact/traiter.ts`, et la CI ne tourne plus.

## À faire
1. `git fetch origin && git checkout claude/repli-axion-sans-apporteur && git merge origin/main`.
2. Résous `traiter.ts` en gardant LES DEUX apports :
   - celui de la PR : option `repliAxion` et choix du schéma `equipe || repliAxion ? unifiedContactSchemaEquipe : unifiedContactSchema` ;
   - celui de #4282 : ce que main a changé pour le formulaire v2027 à 3 champs.
   Lis `git show origin/main:src/features/unified-contact/traiter.ts` et `git log -p -1 1409379da6 -- src/features/unified-contact/traiter.ts` avant de trancher. Aucun comportement de main ne doit être perdu.
3. Vérifie le test e2e 27 (h) contre la NOUVELLE page /fr/contact de main : `src/app/[locale]/contact/_v2027/Corps.tsx` et ce qui la sert, avec ou sans `?depuis=relais-equipe`. Si le formulaire servi n'est plus le formulaire unifié (`#unified-*`, bouton « Envoyer ma demande », « Demande reçue. »), adapte le test (h) aux vrais champs, au vrai bouton et au vrai message de succès de la page actuelle. L'attente reste la même : un 307 vers le formulaire d'Axion-IA.com, et aucune transmission à l'apporteur.
   Vérifie aussi que la redirection 307 de la PR mène toujours à une page qui accepte l'envoi : la destination `/fr/contact?depuis=relais-equipe` doit marcher avec la page v2027.
4. Fais `pnpm vitest run tests/unit/ci tests/unit/equipe` et les tests unitaires de `src/features/unified-contact` et de `src/app/[locale]/contact`, puis Prettier et ESLint sur les fichiers touchés.
5. UNE seule poussée (jamais `--no-verify`).
6. Rapport sur `verdict/fix-4230-conflit`, fichier RAPPORT.md : tête poussée, résolution du conflit, test (h) adapté ou non, et tests joués.
