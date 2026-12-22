FAIT : PR n° 4530, commit 6d778d15, interrupteur laissé éteint. Points 1 à 6 corrigés.
1. Question et décision : seulement si `auteur = apporteur` ; plus de repli sur l'apporteur de la demande.
2. Au départ : `equipe.e_mails_demande_appel` relu pour les trois e-mails (base muette = erreur, donc réessai). Question et décision : opposition et apporteur inactif relus ; la décision a son lecteur.
3. Rappel : `dejaEnvoye` puis `jobIdDejaGare` avant l'envoi (`null` = rien ne part). Deux passages en validation = une seule ligne garée.
4. Tests ajoutés : clôture « maintenir » (un appel, bon `ligneId`), « ne pas retenir » (aucun), erreur (clôture gardée) ; passage `demandes-reprise` du worker.
5. Examen ouvert (« doute ») n'est plus « tranchée ». Le catalogue dit « pas encore branché ». Pour l'interrupteur, une garde interdit cette formule sur une clé qui a un lecteur : il dit « aucun écran ne l'envoie encore ».
6. Rappel filtré par `apporteursAvecRappel`, plus une lecture par pages (20 × 50) : les offres déjà rappelées restaient dans les 50 premières.
Deux conteneurs : forme des tâches et des charges inchangée ; aucune migration.
Mutations : 16, toutes rouges (deux restées vertes au premier essai : une mutation refaite, un test renforcé, puis rouges).
Vitest (4 dossiers + src/lib/email) : 1 030 fichiers ; un seul échec, la garde du point 5, corrigé puis rejoué vert avec les 15 fichiers liés aux interrupteurs.
tsc : 0 erreur (rejoué au commit). ESLint et Prettier : propres. Non joués : build, vraie base, E2E.
Non traités (hors demande) : points 7 (décision non envoyée sans trace), 9 (commentaires périmés), 10 (deux e-mails de suite, à valider). Le point 8 est réglé par le 3.
