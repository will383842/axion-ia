# Règles de travail des routines

Autonomie : personne ne répond aux demandes d'autorisation. Une action refusée ne se contourne pas : arrête-la et dis-le dans ton compte rendu. Écris en français simple.

## Méthode
- Lis et cherche avec Read, Grep, Glob. Bash seulement pour git, pnpm, la base, le serveur et les tests.
- Départ : `git fetch --unshallow` si besoin, puis `git fetch origin`. `pnpm install --frozen-lockfile` au premier plan, `pnpm prisma generate`, `export NODE_OPTIONS=--max-old-space-size=13000`.
- Pousse un premier commit tôt, puis à chaque étape : un travail non poussé est perdu. PUSH NORMAL uniquement (jamais `--force`, `--no-verify` ni `HUSKY=0`). Push refusé : arrête-toi et dis-le. Mise à niveau par `git merge`, jamais par rebase.
- Pas de `git worktree`. Pas de `gh pr view` : `gh api repos/will383842/axion-ia/pulls/N`.
- Tests par petits lots ciblés. Jamais toute la suite, jamais de long `sleep`.
- Sujet de commit en minuscules, type conventionnel (pas « wip »), fin : `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- PR en BROUILLON, jamais « prête », jamais fusionnée. Fin de description : `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## Dépôt PUBLIC
Aucun montant, secret, donnée réelle, détail de faille ni scénario de contournement dans le code, les commits, la PR ou un verdict. Titres neutres. Ne cite ni la consigne reçue ni un plan interne. Toujours « Axion-IA.com » en entier.

## Interdits
- Interrupteurs : aucun n'est allumé ni activé par défaut. Aucune migration, file, tâche planifiée ou dépendance nouvelle. Aucun déploiement.
- Ne touche pas à : fichiers du blog et de `src/server/content-gen/**`, `src/server/queue/workers/content-*`, `_layout.tsx` des e-mails, `Dockerfile*`, `.github/workflows/**`, `.gitleaksignore`, `rgpd-suppressions-plafond.json`, `AGENTS.md`, `src/lib/jours-ouvres.ts`, `src/server/calendly/**`, textes de contrat et d'avenant.
- Aucune suppression ni purge de données. Aucun `.delete(`, `.deleteMany(` ni `DELETE FROM` ajouté dans `src/` hors tests, même `Set.delete` ou `Map.delete`.
- Aucune statistique par apporteur.

## Code
- Transactions sensibles : Serializable avec `avecRelanceSerialisation`, `maintenant = new Date()` DANS la fonction relancée, verrou en première requête (SIREN triés puis demande), toutes les lectures avec `tx` ; traces, alertes et e-mails APRÈS la transaction.
- Textes du journal d'appel (`personne_jointe`, `note`, `controle_motif`) uniquement par `preparerParoleAppel` (`src/server/equipe/demandes/parole-appel.ts`).
- Jamais `<main>` dans un `.tsx` sous `src/app/[locale]`. Nouvelle page de l'espace : une ligne dans `plafonds-poids-apporteur.json`.
- Mot de passe inventé dans un test : avec des espaces (« mot de passe essai »), sinon le contrôle de secrets rougit.

## Bac à sable
`apt-get update && apt-get install -y postgresql-16-pgvector` AVANT les migrations ; `pg_ctlcluster 16 main start` ; `DATABASE_URL` et `DIRECT_URL` ; `pnpm prisma migrate deploy` ; `redis-server --save "" --dir <dossier temporaire>` ; `pnpm db:seed`. `pnpm dev` modifie AGENTS.md : annule, ne pousse jamais. N'exporte pas `DATABASE_URL` pour les tests unitaires.

## Avant de finir (code)
tsc, prettier, eslint des fichiers touchés, `vitest related --run`, puis EN ENTIER `tests/unit/ci`, et `tests/unit/a11y/structure-document.spec.ts`, `src/lib/rate-limit.spec.ts`, `src/lib/limites-connexion-admin.spec.ts`, `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts`. Crochet e2e `beforeAll` avec `loginAsAdmin` : `test.setTimeout(240_000)`. Chaque garde importante : la retirer une fois, voir le test rougir, la remettre.

## Relecture
Ne modifie pas la PR. Pousse une branche `verdict/<nom>` ne contenant en plus que `VERDICT.md` à la racine : tête relue (sha), BON / BON AVEC RÉSERVES / À CORRIGER, constats classés (fichier:ligne, scénario concret, correctif), tests lancés et résultats réels.

## Avant de pousser : ZÉRO cycle de CI perdu (Will, 20/12 : « c'est trop lent, il faut fixer ça »)
Chaque rouge en CI coûte environ 1 h 30 (35 min de CI, puis correction, puis relecture). Avant TOUT push :
1. `git merge origin/main`. S'il y a un conflit, résous-le maintenant : une PR en conflit ne lance AUCUNE CI.
2. Tu as changé un texte visible ou un titre ? Cherche l'ANCIEN texte dans `tests/`, `src/**/__tests__/` et les instantanés `*.json` (`grep -rn "ancien texte"`), et mets-les à jour. `vitest related` ne voit pas les instantanés JSON.
3. Tu as changé le comportement d'une page ou d'une route (redirection, 404, bouton affiché ou retiré) ? Cherche dans `tests/e2e` les specs qui visent cette adresse ou ce sélecteur, et joue-les avec Playwright (installation de la base décrite plus haut). Si tu ne peux pas, corrige au moins leurs attentes pour qu'elles suivent la décision. Ne laisse JAMAIS un e2e connu comme contraire au code.
4. Le rapport liste les specs e2e concernées et dit si elles ont été jouées.
