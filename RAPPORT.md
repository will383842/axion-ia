# Correction PR 4230 : apporteur en pause

- Sha poussé sur claude/repli-axion-sans-apporteur : 4fa51023
- Code : ficheEnPause (repli-fiche.ts), redirection 307 vers le formulaire sur la page et sur /contact, commentaire de reglages.ts corrigé.
- Tests unitaires mis à jour ou ajoutés : repli-fiche, redirection-page-retiree, contact-sous-page, hubs-par-type.
- E2E modifié : tests/e2e/apporteurs-ui/29-parcours-appel-complets.spec.ts (cas e : la page en pause attend 307).
- Joués : tsc, eslint, prettier (OK) ; vitest src/lib/equipe + src/app/[locale]/equipe : 107 fichiers, 1316 tests passés ; tests/unit/ci : 745 fichiers, 8948 tests passés.
- NON JOUÉ : Playwright (spec 27 cas h, spec 29 cas e) : bac à sable base/serveur non monté dans cette routine. La CI fait foi.
