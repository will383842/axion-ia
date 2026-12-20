# Corrections à faire avant d'allumer la réception « appel »

Branche de départ : `claude/appel-assemblage` (à jour sur origin). Crée `claude/appel-avant-allumage`, PR BROUILLON vers `claude/appel-assemblage`, titre neutre. Verdict : branche `verdict/appel-avant-allumage`, fichier `VERDICT.md`.
Lis d'abord `git show origin/verdict/controle-final-4186:VERDICT.md` (point 3). Une autre routine termine `claude/appel-retouches-finales` : regarde son diff, ne refais pas ce qu'elle fait, vérifie par `git merge-tree` que les deux se réunissent.

## À faire (test rouge d'abord, puis code minimal)
1. Préavis de résiliation : l'avenant d'appel vaut encore pendant le préavis. Les e-mails d'appel (offre, rappels, suites) ne sont donc plus retenus pour le seul motif « préavis » dans `relecture-au-depart.ts`. Le motif reste pour tous les autres e-mails ; la fin effective du contrat retient toujours. Vérifie aussi que la carte et le bouton « Je prends » marchent pendant le préavis. Si le texte de l'avenant (`consignes/s3:OPTION-APPEL-TEXTE-FINAL.md`) dit l'inverse, suis le texte et dis-le.
2. Dépendance d'interrupteurs : aucune offre d'appel ne naît si les e-mails d'appel seraient retenus faute de `equipe.garde_demandes`. Une seule fonction « réception réellement en service » lue au même endroit par la naissance de l'offre et par le contrôle au départ. L'écran et la commande des interrupteurs l'annoncent en une phrase claire. Une offre déjà posée garde ses e-mails si l'un des deux est éteint ensuite.
3. Fin de l'avenant demandée par l'apporteur, et renvoi de son exemplaire : toujours possibles en console quand `equipe.avenant_appel` est éteint, pour qui a un avenant accepté. L'interrupteur ne garde que « proposer » et « accepter ».
4. Alertes `alertes-appel.ts`, étapes u1 à u3 : confirme par un test, puis écarte les demandes closes parce que l'entreprise est réservée par un autre et celles attribuées par la console. Aucune alerte n'invite à rappeler un client déjà suivi.
5. `courrier-examen-defavorable.ts` : pendant une mise en ligne, un worker plus ancien ne doit pas envoyer le texte générique. Donne un nom de gabarit propre, sans repli, comme `apporteur-avenant-appel-enregistre` (catalogue, exemple, tests compris). L'ancien gabarit garde son comportement d'avant.
6. Offre éteinte par la fin de l'avenant ou du contrat : la carte ne montre plus « Je prends » ; elle dit simplement que la demande n'est plus disponible.
7. Contrôle version/empreinte de l'acceptation (`acceptation-appel.ts`) : relu DANS la transaction d'écriture.
8. Écris dans `docs/` (au même endroit que les notes d'exploitation existantes du lot) l'ordre d'allumage et la règle : une fois `equipe.avenant_appel` allumé, pas de retour à une version antérieure à ce lot. Court, neutre.

## Contrôles
Tests ciblés, `tests/unit/ci` en entier, gabarits d'e-mail, tests Postgres du lot, et Playwright `30-avenant-option-appel`. Retire chaque garde une fois pour prouver que le test rougit. Interrupteurs tous laissés éteints ; avec eux éteints, comportement identique à la branche de départ. Aucune migration. Outils : Read/Grep/Glob pour lire et chercher ; commandes Bash simples, une à la fois. Ne pose jamais de question. Pousse à chaque étape.
