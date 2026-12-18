# VERDICT relecture PR #4037 (tête 3d47d6ac) — BON

Lecture seule via `gh pr diff 4037`. 4 fichiers touchés ; `alerte-telegram.ts` NON touché (confirmé).

## Points demandés
1. Texte sans promesse d'arrêt complet : OK. `surveillance-passages.ts:235` ne promet plus ; la limite (même worker, arrêt complet = supervision Coolify) est écrite en `:246-248` et dans `apporteur-crons-worker.ts:21-22` du bloc ajouté.
2. Commentaire UTC : OK (`surveillance-passages.ts:253`, « clé fixe, pas une clé par heure UTC »).
3. Cadence : OK. Alerte au départ (`premiere` = état absent), relance ≤ 6 h (dédoublonnage `isDuplicate` clé fixe, TTL 6 h), « rétabli » une seule fois (`redis.del(...) !== 1` → un seul passage gagne, puis libération du dédoublonnage), silence si Redis stub (`stub()`) ou muet (`lireDernierPassage` → null, `isDuplicate` fail-open puis catch).
4. Libellé sans promesse sur fenetreRappel : OK, aucune mention.
5. Imports dynamiques fusionnés (`apporteur-crons-worker.ts` ~l.281-282) : OK. Contrôle demandes isolé de `verifierPassages` par un `try` interne : OK en effet (voir remarque 1).
6. Tests : réels et pertinents. Horloge simulée avec magasin à TTL (pas de mock complaisant) ; cas : seuil exact 20 min, alerte+texte exact, 2e alerte bloquée jusqu'à 5,9 h puis relance à 6,1 h, rétabli unique, rétabli sans alerte, stub, refus Telegram → clé libérée. `passerReprise` : horodatage `demandes-reprise` posé ; non posé si `passerRepriseDemandes` lève (vérifié : `reprise.ts` relance bien les erreurs réelles, `throw e`).
7. Aucun nom de tiers, e-mail ou téléphone dans les textes ; test négatif en place.
8. Description de PR : « Aucun interrupteur nouveau » exact (rien ajouté dans les clés/flags ; le passage reste sous `fenetreRappel` existant).

## Remarques non bloquantes
1. `apporteur-crons-worker.ts` ~l.297 : `verifierPassageDemandes()` n'a pas son propre `try` ; il est dans le `try` externe, dont le `catch` (~l.301) reprend le même message « surveillance des passages en échec ». Sans conséquence (la fonction ne lève jamais) mais la description dit « son propre try » : à nuancer, ou ajouter un `try` dédié avec message distinct.
2. `surveillance-passages.ts:251-253` : si l'envoi de « rétabli » échoue, l'état est déjà supprimé : message perdu, sans nouvelle tentative (assumé « une seule fois », au plus une fois).
3. `surveillance-passages.ts:~235-240` : si Redis est vidé (clé d'horodatage absente) pendant qu'un état « en cours » existe, l'état reste jusqu'à 30 j puis un « rétabli » tardif peut partir. Cas rare.
4. `apporteur-crons-worker.ts:~136` (préexistant) : `passerSurveillance` suit `passerInvitations()` qui n'a pas de `try` ; une panne persistante de celle-ci coupe toute la surveillance, demandes comprises. À traiter en lot à part.
5. `passerReprise` : l'horodatage vient après `passerGardes`/`passerAlertesDemandes` (ceux-ci avalent leurs erreurs, donc pas de faux retard).
