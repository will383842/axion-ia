# FIX-4295-B : rapport

Tête poussée de `fix/logo-l2-partout` : `dda3a3c4dfcf272eb857d45728aeab306b61ef70` (brouillon, une seule poussée, sans `--no-verify`).

## Fait

1. Page de contact (`equipe/[slug]/contact/page.tsx`) : l'interrupteur `equipe.logo_photo` est lu une fois (`.catch(() => false)`) et passé à `ficheDepuisMembre({ logoPhoto })`.
2. Dossier d'examen (`server/equipe/examen/dossier.ts`) : même lecture, les noms de `photo.fichiers` suivent l'état. Aucun autre appelant ne compare ces noms ; l'empreinte du dossier change avec l'état (voulu, couvert par un test).
3. Tests des deux états (allumé / éteint) : `construireHubEquipe`, `composerHubType`, `construireListeStudio` (`src/lib/equipe/__tests__/logo-photo-etat-listes.spec.ts`), page de contact (`.../contact/__tests__/logo-photo.spec.tsx`), dossier d'examen (`src/server/equipe/examen/__tests__/logo-photo.spec.ts`, avec le cas « lecture en échec = éteint »).
4. Le mock de `contact-sous-page.spec.tsx` porte maintenant `CLES_EQUIPE` (il cassait sinon).

## Résultats réels

- Essai de retrait de l'option dans les cinq fonctions : 6 tests sur 13 rougissent (les cas « allumé » et l'empreinte) ; fichiers remis ensuite.
- Vitest `src/lib/equipe`, `src/server/equipe`, `src/app/[locale]/equipe`, `src/server/content-gen/pages-collaborateurs` : 253 fichiers passés, 1 en échec (`contact-sous-page.spec.tsx`, mock sans `CLES_EQUIPE`), corrigé ; ce fichier rejoué : 7/7.
- Vitest liés (`components/admin/collaborateurs`, `server/actions/equipe`, `components/equipe`, `forcage-ne-leve-aucune-garde`) : 90 fichiers, 1017 tests passés.
- tsc : sans erreur. Prettier : conforme. ESLint des fichiers touchés : propre.
- Fusion de `origin/claude/page-apporteur-claire` puis de `origin/main` (deux fois, la seconde juste avant la poussée) : sans conflit.

## Non joué

- `tests/unit/ci` en entier et les quatre specs de fin de consigne : non joués ; la CI les rejouera.
- E2E : aucune spec `tests/e2e` ne vise la page de contact ni l'adresse des photos de cette façon ; seul `tests/e2e/pages-collaborateurs/empreinte-dossier.ts` appelle le dossier, sans attente sur les noms de fichiers. Non joué (pas de base installée).
