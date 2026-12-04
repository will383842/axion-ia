# Pages équipe D8b — renvoi du lien de retrait sûr et restauration du jeton

## Quoi

- **Renvoi interdit hors publication** : `renvoyerLienRetraitCollaborateur` relit la fiche
  (`status`, `erasureRequestedAt`) avant tout envoi. Si elle n'est pas `publie`, ou si un
  effacement est en cours, l'action répond
  `Fiche non publiée : aucun lien à renvoyer.` et n'appelle jamais `remettreLienRetrait`
  (donc ni e-mail, ni écriture du jeton).
- **Course couverte dans `remettreLienRetrait`** : l'écriture du nouveau jeton passe par
  `updateMany` avec `status: "publie"` et `erasureRequestedAt: null` dans le `where`.
  « 0 ligne écrite » est traité comme `introuvable`.
- **Restauration de l'ancien jeton** : si l'e-mail ne part pas, on remet l'ancien
  `withdrawTokenHash` lu avant l'écriture (au lieu de `null`), et seulement si le nouveau
  jeton est toujours en place (`where { id, withdrawTokenHash: nouveau }`). Si l'ancien
  était `null`, on remet `null`.
- **Messages** : l'échec du renvoi indique désormais
  « vérifiez l'adresse de la fiche puis réessayez ».
- **Journalisation de l'effacement** : le `catch` de la transaction d'effacement journalise
  `[equipe-effacement] transaction échouée` avec le code d'erreur seulement, sans donnée
  personnelle.

## Fichiers

- `src/server/actions/equipe/collaborateurs.ts`
- `src/server/equipe/retrait/retrait.ts`
- `src/server/actions/equipe/__tests__/collaborateurs.spec.ts`
- `src/server/equipe/retrait/__tests__/retrait.spec.ts`

## Tests

Ajouts / mises à jour :

- fiche `retire`, `brouillon`, `a_valider` et fiche en cours d'effacement : `ok: false`,
  ni `sendEmail`, ni écriture de `withdrawTokenHash` ;
- renvoi réussi : jeton neuf posé avec `where { id, status: "publie", erasureRequestedAt: null }`,
  puis e-mail envoyé à l'adresse de la fiche ;
- échec d'envoi au renvoi : l'ANCIEN jeton est remis (pas `null`) ;
- échec d'envoi sans ancien jeton : remise à `null` ;
- aucune ligne écrite (fiche dépubliée entre-temps) : `introuvable`, aucun envoi.

Commande :

```
pnpm exec vitest run src/server/actions/equipe/__tests__/collaborateurs.spec.ts src/server/equipe/retrait/__tests__/retrait.spec.ts
```

Résultat réel : **2 fichiers, 133 tests passés** (105 + 28).

## Vérifications

- `pnpm exec eslint` sur les quatre fichiers : **OK** (aucune erreur).
- `pnpm exec tsc --noEmit` : **non exploitable** — le processus est tué par un défaut de
  mémoire (« JavaScript heap out of memory », ~4 Go) après ~46 s, deux fois de suite.
  Aucune sortie de diagnostic n'a donc pu être lue.
- `pnpm exec prettier --write` sur les quatre fichiers : **non exécuté** — l'environnement
  a refusé la commande (« This command requires approval ») à chaque tentative. La mise en
  forme a été vérifiée à la main contre `.prettierrc.json` (guillemets doubles, virgules
  finales, largeur 100, LF).
- Aucun commit : modifications laissées dans l'arbre de travail.
