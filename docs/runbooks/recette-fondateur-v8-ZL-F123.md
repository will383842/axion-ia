# Recette manuelle obligatoire : page fondateur sur le gabarit collaborateur (ZL-F123)

Les trois contrôles de `tests/e2e/equipe-fondateur.spec.ts` se sautent en Gate B tant que `REVALIDATE_SECRET` n'est pas posé côté serveur et côté Playwright. Gate B verte ne prouve donc pas que la nouvelle page a été rendue.

**À faire juste après l'allumage** de `equipe.page_fondateur_v2`, sur `/fr/equipe/williams` :

1. La page répond 200, `data-gabarit="collaborateur"` est présent et le H1 est « Williams Jullin, fondateur d’Axion-IA.com » (même gabarit qu'un collaborateur homme, maquette `gabarit/v10b`).
2. Le `<title>` commence par « Williams Jullin, fondateur d’Axion-IA.com » et le JSON-LD ne contient qu'un `@graph`.
3. Éteint, la page rend l'ancien arbre (aucune régression) ; corps ≥ 18 px, boutons ≥ 48 px.
