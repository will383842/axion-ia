# Relecture d'ensemble du parcours de l'avenant n° 2 et de la signature du contrat 2.11 (PR #4205)

Tête à relire : `fc057030228c41ac07e353e5995c4f7b3b5d8359` (branche `claude/avenant-2-11-parcours`). LECTURE SEULE : ne pousse rien sur cette branche. Verdict : branche `verdict/relecture-4205-finale`, fichier `VERDICT.md`, poussé dès les premiers constats puis complété. Dis en tête : BON, BON AVEC RÉSERVES ou À CORRIGER, pour la FUSION (fonctions éteintes) et séparément pour la MISE EN SERVICE.

Lis d'abord les verdicts `verdict/relecture-4205`, `verdict/avenant-2-11-tests`, `verdict/signature-2-11`, `verdict/avenant-2-11-corrections-finales`. Ne refais pas ce qu'ils prouvent déjà ; vérifie que leurs constats sont réellement corrigés dans la tête.

## À contrôler
1. Éteint (`APPORTEURS_CONTRAT_2_11` absent) = comportement identique à `main` : signature, avenant n° 1, e-mails, relances, commissions, réservation. Compare `git diff origin/main fc057030` fichier par fichier.
2. Allumé : signature directe du 2.11, avenant n° 2 pour un signé 2.6, 2.8, 2.9 (avec ou sans avenant n° 1), refus, relance, proposer à tous. Version, empreinte, date d'effet et règle de réservation justes partout ; exemplaire remis = texte accepté. Textes de l'avenant et du contrat identiques à `main`.
3. Cas limites : double clic, dossier incomplet, interrupteur éteint après une signature, worker plus ancien que le site.
4. Isolement entre apporteurs et preuve de signature.
5. Ce qui n'a JAMAIS été joué : Playwright `29-avenant-2-contrat-2-11`, la signature directe 2.11 à l'écran en 360 px et 1280 px, `next build`, `pnpm bundle:check`, `pnpm bundle:apporteur`. Monte le bac à sable comme Gate B (`next start` sur le build, Postgres et Redis locaux, base semée, bac à sable armé), comme l'a fait `verdict/controle-final-4186` (section 4).
6. `tests/unit/ci` en entier et `src/server/qualiopi/financements/__tests__/aucun-e-mail-ne-parle-de-financement-tiers.spec.tsx`.

Pour chaque défaut : fichier et ligne, scénario, gravité, correctif exact. Aucun détail sensible dans le verdict. Outils : Read/Grep/Glob pour lire et chercher ; commandes Bash simples, une à la fois. Ne pose jamais de question.
