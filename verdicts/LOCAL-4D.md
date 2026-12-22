# LOCAL-4D : verdict

Fusion de origin/main (#4402) dans claude/local-google. Commit de fusion 6e2b10274, poussé sans force.

## Choix par fichier

- `[slug]/page.tsx` : gabarit `ProfilCollaborateur` de main conservé ; ajout de local-google conservé : métadonnée `index:false, follow:true` si l'interrupteur est éteint (`generiquesIndexables()`) et section de contenu local après le gabarit. `FicheWilliams.tsx` et `HeroCollaborateur.tsx` non touchés.
- `equipe/page.tsx`, `hub.ts`, `provisoire-lecture.ts` : interrupteur lu par `generiquesIndexables()` (panne = éteint), qui ne commande que l'ItemList ; liste visible et carte indépendantes.
- `equipe.xml/route.ts` : pages génériques au plan seulement si l'interrupteur est allumé.
- Tests (3 fichiers en ajout des deux côtés) : union, tests éteint/allumé conservés.

## Tests réels

Aucun marqueur de conflit restant. Vitest sur `src/app/[locale]/equipe`, `src/app/sitemaps/equipe.xml`, `src/lib/equipe`, `fil-ariane-equipe-auteur.spec.ts`, `carte-france.spec.tsx` : 132 fichiers, 1529 tests passés. Hooks de commit (types, radius…) passés.

## Incertain

- Le message `merge: main dans local-google` est refusé par commitlint (type absent de la liste) : le commit s'intitule `chore(equipe): merge main dans local-google`.
- Je ne suis pas allé jusqu'au rendu navigateur de la page générique avec le contenu local sous le nouveau gabarit.
