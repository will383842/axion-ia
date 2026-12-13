## L4e bis : durcissement de la sonde de livraison

Quatre défauts relevés à la relecture de #3607 (interrupteur `SONDE_LIVRAISON_ENABLED` toujours éteint par défaut) :

1. `client.lireEntetes` est maintenant dans un try/catch : un échec de lecture ne fait plus tomber le passage en « erreur ». Sur un état du jour, on réessaie au passage suivant ; sur un état de la veille, `viderEtat()` puis la sonde du jour part.
2. Un état provisoire est écrit AVANT l'envoi : si l'envoi réussit mais que l'écriture finale échoue, le passage suivant retrouve le jeton et ne renvoie pas de message.
3. Si le message n'est pas dans la boîte de réception, on cherche aussi dans les indésirables (`listerMessagesIndesirables`) : verdict « arrivé en indésirables » (à corriger) au lieu de « non reçu ». « Non reçu » exige désormais que les deux lectures aient réussi et soient complètes.
4. Tests ajoutés : échec de `lireEntetes` (jour et veille), état provisoire, indésirables (trouvé / illisible).

Fichiers : `src/server/email/sonde-livraison.ts`, `src/server/email/__tests__/sonde-livraison.spec.ts`. Pas de migration, ni `ci.yml`, ni `schema.prisma`.

Les numéros de ligne de la consigne ne correspondaient pas au fichier réel (372 lignes) ; les défauts ont été corrigés aux endroits équivalents. Tests non lancés en local (PC sans mémoire) : la CI les exécute.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
