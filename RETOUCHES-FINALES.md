# Dernières retouches du lot « appel »

Branche de travail : `claude/appel-retouches-finales`, créée depuis `origin/claude/appel-assemblage`. PR en BROUILLON, base `claude/appel-assemblage`. Aucune migration, aucun interrupteur allumé, `ci.yml`, `Dockerfile`, `_layout.tsx` et textes contractuels non touchés. Ne touche pas aux fichiers `avenant*` ni à `appel-vue.ts`, `construire-appel.ts`, `CarteAppel.tsx`, `appel-gestes.ts` (autre tâche en cours sur `claude/appel-avenant`). Outils : Read, Grep, Glob ; commandes Bash simples, une à la fois.

Lis `git show origin/verdict/appel-recette-finale:VERDICT.md`, puis fais, interrupteurs éteints = comportement identique :
1. **Point 5 bis.** Une demande attribuée à un apporteur (affectation, forcée ou non) sort de la file « à appeler » et des alertes de l'équipe. État terminal visible : « Attribuée à un apporteur ». Si aucun échange avec le client n'est noté, la ligne dit en plus « Appel du client non noté », sans alerte. Vérifie tous les lecteurs de `etat-rappel.ts` et les tâches de fond. Dans le formulaire d'attribution, une phrase simple : « Assurez-vous que le client a été appelé, ou qu'il le sera. »
2. **Console, attribution** : confirmation visible à l'endroit du clic, focus dessus, et qui survit au rafraîchissement. Même défaut à corriger dans `ConfirmerAttribution`, `EtendreALEntreprise`, `PriseEnChargeSociete`, `AnnulationRendezVous` et `ActionsPresentation` : reprends le procédé de la PR #4199.
3. **Point 9.** « Ma page » et son export ne montrent le numéro que si le client a accepté d'être rappelé, par la même règle que la carte d'appel. Si l'accord est absent d'une ancienne demande, garde le comportement actuel et explique-le dans le verdict.
4. **Point 10.** Heure du jugement prise DANS la transaction relancée ; échec d'écriture conditionnelle rendu par un message clair ; option posée sur un SIRET sans SIREN close aussi (SIREN = 9 premiers chiffres d'un SIRET valide).
5. **Point 11.** Les deux envois suivent le même interrupteur que les autres ; le bouton « demander le message » disparaît quand la réception est éteinte.
6. **Point 12.** Une panne de lecture de l'examen n'arrête plus toute l'étape des commissions : seules les commissions concernées attendent, rien n'est versé par défaut pour elles, une alerte part. Supprime la fonction en double.
7. **Point 13.** Remets `examen-appel-simultane.spec.ts` à niveau.
Point 7 du verdict (date de validation) : NE CHANGE RIEN, la règle suit le texte de l'avenant.

Test d'abord pour chaque point, et il doit rougir sans le correctif. Postgres local pour les points 4 et 6. Joue les parcours Playwright touchés si possible (27, 28, 29 et l'attribution par l'équipe, à ajouter). Fin : tests ciblés, `tsc`, ESLint, Prettier, `tests/unit/ci`. Verdict : branche `verdict/appel-retouches-finales`, fichier `VERDICT.md`.
