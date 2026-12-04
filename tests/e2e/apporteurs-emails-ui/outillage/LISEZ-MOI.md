# E-mails des apporteurs par l'écran — bac à sable local

Données entièrement fictives ; **aucun e-mail réel** : le worker d'e-mails tourne en local et envoie vers un
**puits SMTP** (`puits-smtp.mjs`, 127.0.0.1:2525) qui capture tout et ne relaie rien. Les specs lisent le puits
(HTTP 127.0.0.1:8026), vérifient objet, habillage commun (salutation « Bonjour X, » seule sur sa ligne, signature),
pièces jointes (présentes, non vides, PDF qui commence par `%PDF-`) et captent le rendu (clair, sombre, mobile 390 px).
Les specs se sautent sans `APPORTEUR_BAC_A_SABLE=1` : la CI ne les joue pas.

Mise en place (en plus de `tests/e2e/apporteur-parcours-complet/outillage/LISEZ-MOI.md`) :

1. Postgres 16 + pgvector (base dont le nom contient `e2e`), Redis, `pnpm prisma migrate deploy`, `pnpm db:seed`.
2. `node tests/e2e/apporteur-parcours-complet/outillage/faux-services.mjs <certs>` (faux R2 / SIRENE / ClamAV).
3. `node tests/e2e/apporteurs-emails-ui/outillage/puits-smtp.mjs`
4. `pnpm dev` ET `pnpm worker` (mêmes variables : `SMTP_HOST=127.0.0.1 SMTP_PORT=2525`, **sans** `SMTP_USER`/`SMTP_PASS`,
   `DOSSIER_BALAYAGE_ENABLED=false`, variables listées dans `apporteurs-ui/outillage/LISEZ-MOI.md`).
5. `APPORTEUR_BAC_A_SABLE=1 npx playwright test -c tests/e2e/apporteurs-emails-ui/outillage/playwright.config.ts`

Pièges mesurés :

- le worker d'e-mails plafonne à **40 envois par heure** (`limiter` BullMQ) : une campagne l'atteint vite et les e-mails
  restent « en attente » sans erreur. Les specs remettent ce compteur à zéro (Redis local) ;
- **redémarrer le puits** coupe la connexion en pool du worker : redémarrer aussi le worker ;
- ne jamais vider les clés `auth:*` de Redis : la session admin partagée tombe et la connexion atteint son plafond ;
- les clics avant hydratation sont perdus : les specs rejouent le clic (`toPass`).

Captures : `captures/` (rendus des e-mails `NN-….{clair,sombre,mobile}.png`, écrans de la console `apercu-*.png`).
