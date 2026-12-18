BON AVEC RÉSERVES

# Relecture ciblée PR #4041

Tête relue : 0f9e768c. Le commit 72f63d20 est introuvable (réécrit ou absent du dépôt). Base de relecture : 0c1325eb1a, le premier commit propre à la PR. Relus : 5b83b22ed0, 7580d1f8e3, cdf087ff6a, 0f9e768c84. Les commits venus de main sont exclus.

## Constats

**Réserve (moyenne)** : le silence du refus neutre n'est prouvé que par un test d'intégration, qui exige une base de données et n'a pas été lancé ici. Les tests unitaires « lien faux », « demande d'un autre apporteur » et « identifiant mal formé » (`demandes/__tests__/garde-actions.spec.ts:102-114`) vérifient seulement que le moteur n'est pas appelé. Aucun ne vérifie que `redirect` n'est pas appelé. Si `|| !r.code` disparaissait de `garde-actions.ts:134`, ces tests resteraient verts. Il suffit d'ajouter `expect(h.redir).not.toHaveBeenCalled()` à ces trois tests.

**Remarque (faible)** : le refus « emprunt » est rendu avant la vérification « la demande est la sienne » (`garde-actions.ts:~92-100`). L'identifiant repris dans l'adresse vient du formulaire de l'utilisateur lui-même. Il est contrôlé (UUID, segments sûrs) et ne s'affiche dans aucune carte qui n'est pas la sienne. Aucune fuite, mais ce n'est pas un refus « neutre » au sens strict.

## Points demandés

1. **Refus neutre silencieux : OK dans le code.** `refus()` rend par défaut un code vide (`garde-actions.ts:41`). `formulaireGarde` sort sans rediriger si le code est vide (`:134`). Les refus neutres sont : lien faux, identifiant mal formé, demande d'un autre apporteur, et toute exception. Seuls le moteur (`CODE_PAR_RAISON`) et l'emprunt portent un code. Voir la réserve ci-dessus pour la preuve par test.
2. **`garde-clic.ts` : comportement inchangé.** Les quatre messages et le type `Raison` sont déplacés vers `garde-messages.ts` et réexportés avec les mêmes noms. Les textes sont identiques et la logique n'est pas touchée.
3. **Source unique : OK.** `garde-messages.ts` alimente `garde-clic.ts` et `textes-garde.ts`. `lecture-refus.ts` ne reprend qu'un code connu (`Object.hasOwn`) et un UUID strict. L'écran n'affiche la phrase que dans la carte de la demande concernée, ce que prouve le test à deux demandes de `offres-en-cours-doublon.spec.tsx`.
4. **Tests non muets : OK sauf la réserve.** Le test du message d'acceptation vérifie maintenant que les bornes de la tranche existent (`offre-textes-et-coordonnees.spec.ts`). Le test d'isolation (`isolation-entre-apporteurs.spec.ts:~1983`) a été précisé, pas affaibli : il attend l'adresse exacte du refus « refus » au lieu de « undefined ». Le test de neutralité de l'isolation (A avec la demande de B) est inchangé. Le test des raisons itère sur `RAISONS_REFUS` et ne peut plus oublier une raison.
5. **Espace V10 : non cassé.** Le seul fichier `_v10` touché est un test. Il passe `refus` à `VueDemandesV10` et le test de rendu est vert. Aucun code V10 modifié.

## Tests lancés (résultats réels)

- `pnpm install --frozen-lockfile` : OK.
- `vitest run` sur `demandes/__tests__`, `_v10/__tests__/offres-en-cours-doublon.spec.tsx`, `src/server/equipe/demandes/__tests__` et `traiter-identique.spec.ts` : **39 fichiers, 402 tests passés, 1 « todo »**.
- `tsc --noEmit` : aucune erreur.
- `vitest related` sur les 127 fichiers de `src/` de la PR : abandonné (trop long, timeout). Il est remplacé par les dossiers ciblés ci-dessus.

## Non vérifié

- Le test d'intégration d'isolation (`tests/integration/apporteurs/…`) n'a pas été lancé : pas de base de données.
- ESLint et Prettier non lancés.
- Le commit 72f63d20 n'existe pas : tout ce qui a pu changer entre lui et 0c1325eb1a n'est pas relu.
- La PR n'a pas été touchée.
