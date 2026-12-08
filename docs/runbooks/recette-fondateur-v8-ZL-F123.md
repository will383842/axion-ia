# Recette manuelle obligatoire : page fondateur v8 (ZL-F123)

Les trois contrôles de `tests/e2e/equipe-fondateur.spec.ts` se sautent en Gate B tant que `REVALIDATE_SECRET` n'est pas posé côté serveur et côté Playwright. Gate B verte ne prouve donc pas que la page v8 a été rendue.

**À faire juste après l'allumage** de `equipe.page_fondateur_v2`, sur `/fr/equipe/williams` :

1. La page répond 200, `data-gabarit="fondateur"` est présent, le H1 contient « Axion-IA.com » et « Une équipe dirigée par Williams Jullin ».
2. Le `<title>` commence par « Williams Jullin, fondateur d’Axion-IA.com » et le JSON-LD ne contient qu'un `@graph`.
3. Éteint, la page rend l'ancien arbre (aucune régression) ; corps ≥ 18 px, boutons ≥ 48 px.
