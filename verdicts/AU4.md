# AU4 : émetteurs des e-mails de suivi des demandes d'appel

Verdict : FAIT (avec un reste).

PR : n° 4530 (brouillon), branche `claude/au4-emetteurs-demande-appel`.

Tests joués : tsc sans erreur ; prettier et eslint propres sur les fichiers touchés ; vitest sur `src/features/apporteurs-reseau`, `src/server/email`, `src/lib/email`, `src/server/equipe` : 898 fichiers, 17 118 tests passés, 0 échec (dont deux nouveaux fichiers : éteint → aucun envoi ; allumé → un envoi, pas de doublon).

Fait : trois émetteurs derrière `equipe.e_mails_demande_appel` (éteint par défaut, non allumé) ; rappel de fin d'offre branché au worker ; décision « maintenir » branchée à la clôture d'examen ; gabarits retirés des dormants.

Reste : la question de la console (A10a) n'a ni bouton ni action d'écran, l'émetteur est prêt ; la décision « ne pas retenir » garde son courrier existant ; allumer l'interrupteur après mise en ligne du worker.
