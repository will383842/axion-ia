FAIT — COR-AU11, PR #4565 (brouillon), branche `claude/au11-e2e-apporteurs`, commit de tête `0e55024a2c456020abb4cbe88bbd29039c59e93b`.

**Cause.** L'action consomme le jeton, puis Next redessine la page dans la même réponse. La page lisait un lien mort et remplaçait le formulaire, qui portait la confirmation, par « Ce lien n'est plus valable ».
**Correctif.** Les deux `page.tsx` montent toujours le même formulaire, à la même place ; le message neutre lui est passé quand le lien est mort. Après une réussite, la confirmation reste à l'écran. Fonctions serveur non modifiées.
**Jeton.** Toujours inutilisable après usage. Recharger affiche le message neutre, identique pour tout lien mort : pas de « déjà fait », qui dirait qu'un lien a existé. Aucune donnée personnelle ajoutée.
**Tests unitaires.** `confirmation-liens-jeton.spec.tsx`, 8 tests sur les vraies pages (nouveau rendu avant ou après la réponse, échec, rechargement) : 4 rouges sans le correctif, 8 verts avec.
**E2E.** Les deux parcours exigent maintenant la confirmation, qui doit tenir 2 s : 15 verts sur 15 (5 tests, 3 passages, 4 workers) sur un build de production local. Version d'avant non rejouée en e2e.
**Autres contrôles.** Vitest équipe, types, ESLint, Prettier : verts. Non joué : Gate B (PR en brouillon), suite e2e entière.
