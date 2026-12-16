# Console : onglet « Commandes »

## Ce qui est ajouté

- Un onglet **Commandes** dans la console (groupe à lui seul, juste avant « Contacts & demandes », donc en haut de la barre), qui liste les commandes tapées dans Claude Code et ce que chacune fait.
- **Un seul fichier de données** à compléter : `src/content/commandes-console.ts` (tableau typé : nom, titre, phrase, quand l'utiliser, ce qu'il faut donner, exemple, catégorie, état, icône). Commandes : /marque-axion, /loop, /schedule, /ship, /code-review, /simplify, et /article en « bientôt ».
- Page : encadré « Comment ça marche » en 3 étapes, recherche, filtre par catégorie (Écrire, Publier, Planifier, Vérifier), cartes avec la commande en grand dans un bloc code, bouton Copier (retour « Copié »), exemple dépliable, carte « bientôt » grisée avec étiquette. Cibles de 44 px, focus visible de 3 px, une colonne sur mobile.
- Jetons `--color-admin-*` existants uniquement, aucun bleu, aucune couleur inventée, pas de capitales espacées, pas de point d'exclamation.

## Fichiers touchés

- `src/content/commandes-console.ts` (nouveau)
- `src/app/[locale]/(admin)/[adminPrefix]/commandes/page.tsx` et `_v2/CommandesV2.tsx` (nouveaux)
- `src/lib/admin-nav.ts` (groupe `commandes`, libellé, ordre, entrée) et `src/lib/admin-nav.test.ts` (compte 197 → 198, ordre des groupes, route ajoutée à la liste de référence)
- `src/components/admin/ui/AdminSidebarNav.tsx` : **hors liste prévue, mais obligatoire** : `GROUP_ICON_MAP` est un `Record<AdminNavGroup, …>`, le typecheck échoue sans l'icône du nouveau groupe (2 lignes).
- `.pr/feat-console-onglet-commandes.md`

## Vérifications faites

- `tsc --noEmit` : propre (avec 13 Go de tas Node ; la mémoire par défaut ne suffit pas).
- ESLint sur les fichiers touchés : propre. Prettier : propre.
- Vitest : `src/lib` (494 fichiers, 10 283 tests) et `src/components/admin/ui` (167 tests) verts, dont les tests de navigation.
- `admin-nav:routes-check` (y compris la passe réciproque) et `anti-hex` : OK.
- Non fait : rendu dans un navigateur (pas de base ni de session admin ici).

## À noter

- Fraunces n'est pas chargée dans la console : le mot en italique retombe sur Georgia.
- `pnpm-lock.yaml` : inchangé, aucune dépendance ajoutée.
