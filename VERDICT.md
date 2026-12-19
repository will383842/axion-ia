# Verdict PR #4175 (relecture)

Tête relue : de98f61688ebfd7ff804467ec39be7c57c90963c

## Verdict : BON AVEC RÉSERVES

## Constats

1. **Interrupteur éteint : le résumé part quand même** (`src/server/equipe/demandes/resume-du-jour.ts`, `doitTravailler`, et test « éteint mais une ligne appel_v4 est ouverte : le résumé part »). Le contrôle demande « interrupteur éteint = aucun envoi ». Ici, éteint + une seule ligne `appel_v4` ouverte = lecture complète et envoi Telegram. De plus, l'interrupteur retenu (`equipe.garde_demandes`, offre de priorité) est une hypothèse de l'auteur. Correctif : choisir l'interrupteur avec Will ; si éteint, sortir sans lire ni écrire, sans l'exception « ligne ouverte ».
2. **Deux envois possibles le même jour après le repli e-mail** (`passerResumeDuJour`, branche échec). Après le 3e échec, l'e-mail part, mais Telegram est retenté à chaque passage (clé libérée, `jourTraite` non posé). Si Telegram revient, le message part aussi (le test « trois échecs = un seul e-mail » le montre : `envoyes[0]` existe après l'e-mail). Correctif : après repli parti, ne plus appeler `alerter` ce jour-là (poser `jourTraite`).
3. **Délai de 10 s traité comme un échec** (`envoyerBorne`) : l'envoi abandonné peut aboutir ensuite ; un 3e « échec » de ce type enverrait l'e-mail en plus de Telegram. Rare ; à noter ou à corriger avec le point 2.
4. **Coût en lecture** : tant que rien n'est « envoyé » (repli, Telegram absent, échecs), chaque passage de 9 h à 12 h relit jusqu'à 2 000 lignes chiffrées (déchiffrement en mémoire) + 2 requêtes, soit ~36 fois. Borné, donc pas de risque mémoire, mais évitable avec le point 2.
5. **Garde assouplie** : `resume-du-jour.ts` ajouté aux exceptions de `le-journal-d-appel-n-a-aucune-statistique-par-apporteur.spec.ts`. Relu : totaux globaux, aucun `GROUP BY` ni `apporteur_id` ; acceptable, la contre-garde existe.
6. **Donnée personnelle** : le nom d'entreprise d'une entreprise individuelle peut être un nom de personne et part dans Telegram (nettoyé et plafonné). Réserve mineure, déjà signalée par l'auteur.

## Points vérifiés conformes
- Fenêtre 9 h inclus / 12 h exclu Paris, jours ouvrés du calendrier des demandes : testée (changements d'heure, férié, lundi).
- Un seul envoi par jour avec deux passages simultanés ; Redis coupé : seul le premier passage (9 h 00 à 9 h 04) envoie ; clé libérée seulement sur échec (`alerterUrgent`).
- Appelé dans son propre try/catch, avant `noterReussite` ; une panne n'arrête rien (test du worker).
- Totaux exacts (effacées, doublons, tests, autre régime exclus) ; aucun par apporteur ; aucun `.delete(` ajouté ; import dynamique, lectures bornées.

## Tests lancés (résultats réels)
- `resume-du-jour.spec.ts` sur Postgres 16 et Redis réels : 33/33 verts.
- Worker (`apporteur-crons-surveillance`), `src/server/notifications` (dont Telegram sans donnée personnelle), garde statistiques : 31 fichiers, 384 tests verts.
- `tests/unit/ci` en entier : 246 fichiers verts, 1 sauté (2255 tests verts, 11 sautés).
- 6 mutations, toutes détectées (test rouge) : borne 12 h inclusive ; envoi permissif sans Redis ; doublons comptés ; effacées comptées ; seuil d'échecs à 1 ; demandes de test non écartées.
- Non joués : `tsc` (mémoire du bac à sable insuffisante, abandon), prettier, eslint, `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget`. Aucun envoi réel.
