# Console : « Commandes » rangée avec les outils épinglés

## Ce qui change

Corrige la PR #3714. L'onglet « Commandes » n'est plus un groupe à lui seul en haut de la barre : il est épinglé, juste après « Calendrier éditorial », avec Studio et Usine à contenu.

- Groupe `commandes` supprimé (type, libellé, ordre, icône de groupe dans `GROUP_ICON_MAP`).
- Entrée « Commandes » (`${base}/commandes`, `group: "content"`, `epingle: true`, sans `external`, icône `WandSparkles` déjà en liste).
- `ADMIN_LIENS_EPINGLES.commandes = "/commandes"`.
- Barre : les liens Studio et les épinglés sont codés en dur, pas dérivés des entrées. Ajout d'un `Link` interne après « Calendrier éditorial » (même nouvel onglet : non), avec `aria-current="page"` et fond actif quand la page est ouverte.
- Page `/commandes` et `src/content/commandes-console.ts` inchangés. Aucune nouvelle couleur.

## Fichiers

- `src/lib/admin-nav.ts`
- `src/components/admin/ui/AdminSidebarNav.tsx`
- `src/lib/admin-nav.test.ts` (ordre des groupes sans « Commandes », épinglées + `/commandes` ; le compte reste 198)

## Vérifications

`tsc --noEmit`, ESLint et Prettier sur les fichiers touchés, vitest `src/lib/admin-nav*` et `src/components/admin/ui` (229 tests verts), `admin-nav:routes-check`, `anti-hex:check`.
`pnpm-lock.yaml` : non touché.
