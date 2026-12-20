# Relecture experte de la PR #4205 (avenant n° 2, contrat 2.11)

Lecture et tests seulement : ne pousse RIEN sur `claude/avenant-2-11-parcours`, n'écris que le verdict. Tête à relire : `b4a6cf6a4f`, contre `origin/main` (la migration #4202 est déjà dans main). Lis d'abord `git show origin/verdict/avenant-2-11-parcours:VERDICT.md`, mais vérifie tout par toi-même. Outils : Read, Grep, Glob pour lire et chercher ; commandes Bash simples, une à la fois.

Angles, dans l'ordre :
1. **Interrupteur éteint = identique.** Chaque lecture, écran, e-mail, pièce et règle doit rester ce qu'elle est sur main.
2. **Argent et droits acquis.** `regle-attribution.ts` : la validation au rendez-vous réservé ne vaut que pour un apporteur dont le contrat 2.11 ou l'avenant n° 2 est en vigueur, à partir de sa date d'effet. Jamais de droit perdu, jamais de règle appliquée à un apporteur qui n'a rien accepté. Vérifie tous les appelants.
3. **Contrat et preuve.** Texte signé = texte figé rempli ; empreintes ; trois cases obligatoires, la quatrième facultative et jamais cochée d'avance ; preuve complète ; pièces du n° 1 jamais écrasées ; date d'effet.
4. **Données, concurrence, cloisonnement.** Deux acceptations, acceptation contre retrait, deux avenants en base, « Proposer à tous » rejoué ; erreur d'unicité (P2002) non rattrapée ; un apporteur ne lit ni ne signe l'avenant d'un autre ; « Voir en tant que » ne signe jamais ; rien de personnel dans les traces.
5. **Conflit avec la PR #4203** (`claude/appel-avenant`) : dis comment réunir `apporteur-avenant.tsx` et `regle-attribution.ts` sans rien perdre.

Dans un verdict public, ne décris jamais comment contourner une protection : écris « défaut, fichier:ligne, correctif ». Verdict dans la branche `verdict/relecture-4205`, fichier `VERDICT.md` : BON / BON AVEC RÉSERVES / À CORRIGER, constats classés (bloquant, important, mineur) avec fichier:ligne, scénario et correctif, tests réellement lancés.
