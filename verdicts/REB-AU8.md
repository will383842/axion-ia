FAIT

- PR #4553 rebasée sur `origin/main` (`a9e5ce71c`), nouvelle tête `8b65fecc4` (avant : `fffa8928`), poussée une fois avec `--force-with-lease`. `main` a avancé d'un commit depuis (#4500), sans conflit.
- Conflits : `candidature-recue-avant-l0c.json` et `guide-ia-octet-pour-octet.spec.ts.snap` (références d'e-mails, lignes très longues). Fusion au mot près : le nouveau slogan de `main` (#4464) et « Axion-IA.com » de la PR sont tous deux gardés.
- Diff : les 11 fichiers de la PR seulement, différences mot à mot identiques à celles d'avant le rebase.
- Contrôles sur `8b65fecc4` : Vitest 375 fichiers et 9 571 tests verts, tsc, eslint et prettier verts (l'instantané `.snap` n'est pas vérifié par prettier). La CI complète reste à passer.
