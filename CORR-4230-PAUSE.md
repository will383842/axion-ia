# Correction PR #4230 : apporteur « en pause » → 307 (branche `claude/repli-axion-sans-apporteur`)

Travaille SUR CETTE BRANCHE (`git fetch origin && git checkout claude/repli-axion-sans-apporteur`), push normal, pas de nouvelle PR.

## Le rouge (CI, Gate B tranche 3)
`tests/e2e/apporteurs-ui/27-demandes-depuis-page.spec.ts` (h) : pour un collaborateur dont le réglage `teamMemberReglage.information = "pause"`, `GET /fr/equipe/<slug>` renvoie 200 au lieu de 307 vers `/fr/contact?depuis=relais-equipe`. Le test est JUSTE : décision du 20/12, apporteur parti, résilié, bloqué, suspendu OU EN PAUSE = redirection directe 307 vers le formulaire d'Axion-IA.com, sur la page ET sur `/contact`. Le code est faux : `ficheApporteurSollicitable` (`src/lib/equipe/repli-fiche.ts`) ignore la pause.

## Correctif attendu (minimal)
1. `src/lib/equipe/repli-fiche.ts` : ajoute `ficheEnPause(slug)` (avec `cache`, comme `apporteurDeLaFiche`) : base de stub → false ; lit le `teamMember` publié (même `where` que `apporteurDeLaFiche`), puis `teamMemberReglage.findUnique({ where: { memberId } , select: { information: true } })` ; retourne `information === "pause"`. Toute erreur → false (même règle que la page : une panne laisse la page servie).
2. `src/app/[locale]/equipe/[slug]/page.tsx` (vers la ligne 469) et `src/app/[locale]/equipe/[slug]/contact/page.tsx` (vers la ligne 107) : redirection vers `CIBLE_REPLI` aussi quand `ficheEnPause(slug)` est vrai.
3. Tests unitaires : dans `redirection-page-retiree.spec.tsx`, le cas « sollicitable (actif, préavis, pause) : aucune redirection » devient « actif ou préavis : aucune redirection » ; ajoute un cas « en pause : 307 vers CIBLE_REPLI ». Ajoute le cas pause au `vi.mock("@/lib/equipe/repli-fiche")` de `contact-sous-page.spec.tsx` (mock de `ficheEnPause` à false par défaut, un cas à true → `CIBLE_REPLI`). Adapte tout autre test qui mocke `@/lib/equipe/repli-fiche` (`git grep -l "lib/equipe/repli-fiche"`).
4. Cherche dans `tests/e2e` et `tests/e2e-prod` tout test qui attend qu'une page en pause reste servie (`git grep -n "pause" tests/e2e`), en particulier `tests/e2e/apporteurs-ui/outillage/monde-parcours-appel.ts` (fonction `pause`) et la spec qui l'utilise (parcours 29 ?). Si une spec attend 200 pour une page en pause, mets-la en accord avec la décision (307).
5. Le texte d'en-tête de `src/server/equipe/demandes/reglages.ts` dit « Pause = la page reste en ligne » : corrige le commentaire (« la page renvoie vers Axion-IA.com »).

## Vérifs obligatoires avant push
tsc, eslint et prettier des fichiers touchés ; `vitest related --run` ; `tests/unit/ci` en entier. Puis joue avec Playwright la spec 27 (h) et toute spec e2e modifiée (installation de la base dans CONSIGNES). Rapport court sur `verdict/corr-4230-pause` (`RAPPORT.md`) : sha poussé, fichiers modifiés, tests joués et résultats réels.
