# Verdict LOCAL-2C

**Fait** (commit 30cad38c7 sur `claude/local-tache`, poussé) :
- `contexte` est lu avant `reserver` ; panne avant réservation = rien de réservé.
- Suite de la réservation entourée d'un try/catch : panne avant l'appel = `liberer` ; panne après l'appel (contrôle, solde, enregistrement qui lève) = solde de coupure si pas déjà soldé, brouillon vide daté essais + 1, délai 7 jours, issue `erreur_appel`. Écriture impossible aussi = `panne`.
- `enregistrerFiche` qui refuse après un appel payé : brouillon d'échec écrit (essai compté, délai posé), issue `ecriture_refusee`.
- Socle (`plafonds.ts`, `controle.ts`, `appel-recherche.ts`) non touché.

**Tests réels** : `vitest run src/server/equipe/fiche-departement` = 7 fichiers, 261 tests verts. 7 nouveaux tests échouent sur l'ancien code (vérifié) : contexte avant réservation (2), contrôle qui lève, solde qui lève, enregistrement qui lève, enregistrement refusé, trois pannes de suite = 3 appels au plus sur 5 passages.

**Incertain** :
- Le contexte étant lu avant la réservation, aucun code ne s'exécute entre la réservation et l'appel : la branche « panne avant appel = libérée » est en garde, non testable par injection (le test « contexte qui lève » vérifie qu'aucune réservation n'a lieu).
- Si `solder` lève sans qu'on sache s'il a écrit, un solde de coupure est tenté ensuite : double solde possible seulement dans ce cas limite.
- Un seul commit pour les trois points (pas un par point). Types et lint complets non rejoués ; seul le dossier a été testé. Hook de commit passé.
