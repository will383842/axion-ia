# Tests manquants et deux retouches, avenant n° 2

Branche de travail : `claude/avenant-2-11-tests`, créée depuis `origin/claude/avenant-2-11-parcours`. PR en BROUILLON avec pour base `claude/avenant-2-11-parcours`. Aucune migration, aucun interrupteur allumé, aucun texte validé modifié. Ne touche pas à `signature.ts`, `contrat-v2-9.ts`, `contrat-v2-11.ts`, `contrat-pdf.tsx` (autre tâche en cours). Outils : Read, Grep, Glob ; commandes Bash simples, une à la fois.

Lis `git show origin/verdict/avenant-2-11-parcours:VERDICT.md`, parties « Ce qui n'est pas testé » et « Écarts et réserves ». Fais :
1. Test de rendu RÉEL des trois PDF du n° 2 (avenant, contrat 2.11, preuve avec les quatre cases cochées ou non), sans R2.
2. Test dédié des trois pièces jointes à l'enregistrement d'un n° 2 (`piecesDeLAvenantEnregistre`).
3. Tests de rendu de `BlocAvenant` allumé et de « Proposer à tous » à deux blocs.
4. Test du rendu de l'e-mail côté worker avec une charge `versionCible`.
5. Retouche : libellé de la fiche console. Avec un n° 1 enregistré et un n° 2 proposé, la fiche doit montrer la version en vigueur réelle et la proposition en cours. Éteint : rendu identique.
6. Retouche : page ouverte un jour et acceptée le lendemain. Le texte montré ne doit pas annoncer une date différente de celle de la preuve : affiche par exemple « date de votre acceptation » tant que le clic n'est pas fait, SANS modifier le modèle figé ni son empreinte. Si ce n'est pas possible sans y toucher, ne change rien et explique.
7. Scénario Playwright dans `tests/e2e/apporteurs-ui/` sur le modèle des fichiers existants : proposer, lire, cocher, accepter, refuser, à 360 px et au clavier. Joue-le pour de vrai si l'environnement le permet, sinon dis-le clairement.

Chaque test doit rougir si l'on retire le code qu'il garde. À la fin : tests ciblés, `tsc`, ESLint, Prettier, `tests/unit/ci`. Verdict dans `verdict/avenant-2-11-tests`, fichier `VERDICT.md`.
