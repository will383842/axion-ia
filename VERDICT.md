# Verdict : correction de la CI de la PR #4219

NON CORRIGÉ PAR LE CODE, cause trouvée — tête relue : dc62984eb7b710af2a6a10434bdb12168ac964f4

## Cause

Les trois contextes rouges viennent d'une seule étape : « Tests unitaires ciblés (PR pages) ».
Un seul fichier y échoue : `src/features/apporteurs-reseau/supports/__tests__/affiche-journee-ia.spec.tsx`
(3 tests « zone de sécurité de la page imprimeur »), avec le message « pdftotext (poppler-utils) absent ».
Ce test lit le PDF rendu et, en CI, refuse volontairement de passer sans `pdftotext`.
Le job « ciblés » (`ci.yml`, ~l. 927) n'installe pas `poppler-utils` ; les jobs de couverture (~l. 895) le font.
La PR n'est pas en cause : la sélection ciblée a embarqué ce test (1 627 fichiers choisis), et il ne peut pas passer sur ce job.
« Gate A · couverture » rougit ensuite par conséquence (« Tests ciblés : failure, attendu success »).
« Gate B · per-PR » est vert sur cette tête (run du 20/12, tranches 2 et 7 vertes).
Les autres tests ciblés : 22 930 réussis, 3 échecs, tous ci-dessus.

## Tests locaux (même branche, dc62984e)

`vitest run` sur `src/components/equipe`, `src/app/[locale]/equipe`, `src/features/apporteurs-reseau`,
`src/server/equipe/__tests__/interrupteurs.spec.ts`, `tests/unit/apporteurs/textes-interdits-v10.spec.ts` :
611 fichiers, 7 760 tests réussis, 0 échec. Aucun test n'attend plus l'ancien délai de rapport ni l'ancienne page provisoire.
Les nouveaux fichiers (`BlocAxionProvisoire.tsx`, modifs de `ProfilProvisoire.tsx`) sont couverts par `profil-provisoire.spec.tsx` (4 tests).

## Correctif proposé (hors périmètre : fichier de workflow interdit)

Ajouter au job « Tests unitaires ciblés (PR pages) » la même étape d'installation de `poppler-utils` que celle des jobs de couverture,
puis relancer le run. Aucun changement de code ni de test n'a été poussé sur la branche de la PR.
