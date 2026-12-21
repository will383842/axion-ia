# Verdict R1-CORR (PR #4313)

## Fait
- Garde registre ajoutée à la part du parrain (`passage-quotidien.ts`), après le test du même SIREN : parrain bloqué => alerte à clé stable `apporteur-commission-registre-ferme-parrain-<commande>-<parrain>`, rien d'écrit ni marqué, reprise au passage suivant ; lecture en panne => signalement réseau, sans alerte. Le `continue` n'ôte que le bloc parrain (il est en fin de boucle, la part directe est déjà traitée).
- Commentaire « Dernier contrôle » précisé (il ne concerne que le SIREN) ; texte d'alerte exact.
- 5 tests ajoutés (parrain fermé, reprise, déjà né puis fermé, même SIREN, deux commandes). Le mock du registre devient propre à chaque apporteur.
- Commit 4fc5e08e sur claude/r1-siren-avenant-commission, PR toujours en brouillon.

## Lancé
- vitest : la spec (11 tests) ; passage-commissions*, passage-rendez-vous, registre-apporteur-actif : 6 fichiers, 236 tests verts. Sans le correctif, 3 des 5 nouveaux tests échouent.
- Prettier et ESLint : propres. tsc --noEmit : OK avec un tas de 10 Go (OOM au réglage par défaut).

## Réserves
- Les cas « déjà né puis fermé » et « même SIREN » passent aussi sans le correctif (ils verrouillent un comportement existant).
- Le test à deux commandes vérifie la présence d'alertes/directes sans les compter finement.
- Rien n'a été lancé en CI.
