BON : PR n° 4573 (`claude/au13-console-a10a`, commit b5e88efd), aucun point bloquant.

- Sécurité : super administrateur seul ; rôle et statut relus en base avant toute lecture ou écriture ; les deux interrupteurs relus à chaque geste.
- Une question par appel : place réservée en base sous verrou avant l'envoi. Joué sur un vrai Postgres jetable : 10 tours de 6 envois simultanés, un seul envoi et une seule trace à chaque tour.
- Doublon d'e-mail : journal, corbeille de validation et `jobId` stable. Trace : identifiants et code, jamais le texte. Aucun interrupteur allumé, aucune migration.
- Tests : 175 fichiers, 2 805 passés, 0 échec (61 sautés) ; tsc, eslint, prettier propres. 8 sondes non commitées (rôle en base, interrupteur, place réservée, journal, appel tranché, auteur, texte en trace, bouton) : toutes rouges, témoin vert.

Non bloquant :
1. Une fois mise en file, la question ne peut plus être renvoyée depuis ce bouton, même si l'e-mail échoue ensuite ou est écarté en corbeille : l'écran dit « déjà envoyée ».
2. Le test de concurrence du dépôt simule le verrou ; un essai Postgres, sur le modèle de `examen-appel-simultane.spec.ts`, le garderait. Après rechargement, le formulaire réapparaît.
3. PR en brouillon : la CI complète n'a pas tourné sur ce commit ; écran non vu dans un navigateur.
