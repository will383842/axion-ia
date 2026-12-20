# FIX-4252-MAIN-B : reprise de FIX-4252-MAIN (branche claude/suivi-4213-tests-verrou)

La première routine a fait le travail en local, mais n'a rien poussé : un plugin de confidentialité a refusé ses appels Bash. Reprends la tâche du début.

1. Lis `git show origin/consignes/s3:FIX-4252-MAIN.md`. Résous les 2 conflits comme elle l'a fait :
   - `traiter.ts` : la version de main fait foi ;
   - test 27(h) : version de main (`#f-nom`, `#f-mail`, `#f-msg`, bouton « Envoyer ma demande ») ;
   - garde de #4252 les 307 vers `/fr/contact?depuis=relais-equipe` et le test (h2).
2. Lance des commandes courtes, un seul fichier à la fois. N'affiche jamais le contenu des fichiers de test dans une commande Bash : lis-les avec Read.
3. Si un appel est refusé par un plugin ou un hook, NE CONTOURNE PAS. Arrête-toi, sans rien pousser, et écris la raison dans ton résultat final.
4. Lance vitest sur les dossiers de la consigne, puis tsc, puis Prettier et ESLint sur les 2 fichiers. Fais UNE poussée, puis écris `verdict/fix-4252-main`, fichier RAPPORT.md.
