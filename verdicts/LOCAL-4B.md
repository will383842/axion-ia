# LOCAL-4B : verdict

Branche `claude/local-google`, commit 09685c000.

## Fait
- `generiquesIndexables()` (dans `provisoire-lecture.ts`) : lit `equipe.pages_generiques_indexees`, sans cache. En panne, le résultat est « éteint ».
- Éteint : métadonnée de la page générique en `index: false, follow: true` ; pages génériques absentes de `equipe.xml` et de l'ItemList du département. Allumé : comportement d'avant.
- La liste Équipe et la carte ne lisent pas cet interrupteur (seulement `page_provisoire`).
- Libellé du registre et commentaire de `provisoires-departement.ts` corrigés ; la clé sort de la liste « non branchés ». Aucune valeur par défaut changée.
- `carte-france.spec.tsx` : ce n'était pas un défaut du code. La fiche de test a l'accord neutre, et le libellé « Collaborateur d'Axion-IA.com » est voulu (commit 75d31ce64) ; le test attendait l'ancienne forme. Attentes du test corrigées (+ commentaire de `CarteFrance.tsx`).

## Tests réels (vitest, fichiers touchés)
`provisoire-lecture`, `generiques-departement-coherence`, `carte-source`, `metadata-provisoire`, `equipe.xml/provisoires` : 60 verts. `carte-france` : 25 verts. Prettier et ESLint sur les fichiers modifiés : propres.
Cas éteint/allumé : métadonnée, plan du site, ItemList ; liste Équipe sans lecture de la clé.

## Incertain
- Pas de lancement de tout `src/lib/equipe`, `src/server/equipe` ni `src/app/[locale]/equipe` : un essai trop large a saturé la machine (arrêt du conteneur). Pas de typecheck complet.
- Un test de la liste Équipe vérifie la source (absence de la clé dans `equipe/page.tsx`) plutôt que le rendu.
