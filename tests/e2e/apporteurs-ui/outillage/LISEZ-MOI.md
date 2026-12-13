# Parcours apporteurs par l'interface — bac à sable local

Données entièrement fictives ; jamais la production, aucun e-mail réel (les e-mails restent dans la file
BullMQ du Redis local, sans worker). Les specs se sautent sans `APPORTEUR_BAC_A_SABLE=1` : la CI ne les joue pas.

Mise en place : voir `tests/e2e/apporteur-parcours-complet/outillage/LISEZ-MOI.md` (Postgres 16 + pgvector,
Redis, `prisma migrate deploy`, `pnpm db:seed`, faux R2/SIRENE/ClamAV, `pnpm dev`), puis :

    APPORTEUR_BAC_A_SABLE=1 npx playwright test -c tests/e2e/apporteurs-ui/outillage/playwright.config.ts

`semer.ts` crée des apporteurs fictifs directement en base. Il refuse tout si `APPORTEUR_BAC_A_SABLE` n'est pas exactement `1`, si l'hôte de `DATABASE_URL` n'est pas local, ou si le nom de la base ne contient pas `e2e`, `test` ou `bac` (ex. `axion_e2e`). Les specs exigent aussi exactement `=1`.
Captures : `tests/e2e/apporteurs-ui/captures/` (ignorées par git).

## Variables du serveur à poser (constaté le 2026-12-04)

Sans elles, des parcours échouent pour une raison qui n'est pas un défaut du produit (menu de l'espace
réduit à Accueil / Entreprises / Documents / Aide, écrans de challenge ou de relevé absents) :

    APPORTEUR_MES_COMMISSIONS_ENABLED=true   # Commissions, Stats, Factures dans le menu de l'espace
    APPORTEUR_CHALLENGES_ESPACE_ENABLED=true # Challenge dans l'espace
    APPORTEUR_CHALLENGES_CONSOLE_ENABLED=true
    APPORTEURS_VALIDATION_RDV=true
    APPORTEUR_CHANGEMENT_IBAN_ENABLED=true   # + IBAN_EMPREINTE_SECRET (changement de RIB)
    R2_* / CLAMAV_HOST / NODE_EXTRA_CA_CERTS # faux services (relevés PDF, pièces)

Parcours 19 (espace réorganisé : menu à cinq entrées, accueil « Que voulez-vous faire ? », « Mes supports ») :
serveur lancé avec `APPORTEUR_SUPPORTS_FICHES_ENABLED=true` (+ carte de visite et commissions) et `E2E_SUPPORTS_FICHES=1`.
Le parcours 17 (menu d'avant, libellés à 11 px) se joue, lui, avec cet interrupteur ÉTEINT.

Deux pièges du bac à sable : la limite de débit des déclarations (20 par 15 min et par IP hachée) et celle
du dossier se partagent entre tous les tests (vider les clés Redis hors `bull:*` entre deux campagnes), et un
serveur `pnpm dev` redémarré à chaud peut répondre 404 sur des routes d'admin imbriquées (supprimer `.next`).
Le parcours 12 (`12-declaration-vers-console.spec.ts`) vide lui-même ses clés de débit de déclaration.

## Specs 14 à 16 (rôles, dossiers fermés, espace par onglet)

`monde.ts` sait créer un compte d'administration FICTIF par rôle (`admin-role`, mot de passe connu, sans 2FA ;
adresses `role-<rôle>-e2e@exemple.invalid`), des apporteurs `refuse` / `resilie` / `a_verifier`, un contrat signé
fictif (dans le faux R2) et des pièces fictives. Le limiteur de connexion admin refuse « Trop de tentatives » au-delà
de quelques connexions par quart d'heure : les specs ne se connectent qu'une fois par rôle ; si besoin, vider les clés
Redis hors `bull:*`. Les défauts du produit connus sont portés par `test.fail(...)` : voir
`docs/audits/E2E-PARCOURS-MANQUANTS-2026-12-04.md`.

## Mailpit et garde « aucun message réel » (lot B1)

Les e-mails du bac à sable finissent dans **Mailpit** (`axllent/mailpit`, version exacte dans `docker/docker-compose.yml`) :
SMTP sur `localhost:2525` (1025 dans le conteneur), interface et API sur `http://localhost:8025`. Mailpit garde les
messages et ne les relaie jamais. Démarrage : `docker compose -f docker/docker-compose.yml up -d mailpit`.

Dès que `APPORTEUR_BAC_A_SABLE=1` est armé, `verifierAucunMessageReel(env)` (dans `bac-a-sable.ts`) REFUSE de continuer si :

- `SMTP_HOST` n'est pas local (`localhost`, `127.0.0.1`, `mailpit`), ou `SMTP_PORT` n'est pas `2525` / `1025` (Mailpit) : 25, 465 et 587 sont refusés même sur un hôte local ;
- un identifiant ou jeton réel est posé (liste `SECRETS_REELS` de `bac-a-sable.ts` : SMTP, PowerMTA, MailWizz, ZeptoMail, Zoho,
  Telegram, Calendly, DocuSeal, CRM, Meta, Google Agenda, Cloudflare, Hetzner, Sentry, IndexNow, services d'IA, Stripe, Turnstile).
  Tolérés : `STRIPE_SECRET_KEY` en `sk_test_…` (mode test, aucun argent ni reçu réel) et les clés de test publiques de
  Turnstile (`1x…AA`, `2x…AA`, `3x…AA`) ; `STRIPE_LIVE_MODE=true` est refusé. `CRM_SYNC_URL`, `R2_ENDPOINT` et
  `HETZNER_STORAGE_ENDPOINT` doivent viser un hôte local, `R2_ACCOUNT_ID` un faux R2 (ex. `localtest-axion`) ;
- `DATABASE_URL` n'est pas locale, ou son nom de base ne contient pas `e2e`, `test` ou `bac` ;
- un destinataire annoncé n'est pas en `@exemple.invalid` (second argument).

Garde : `tests/unit/ci/bac-a-sable-n-envoie-rien.spec.ts`. Spec : `00-mailpit.spec.ts` (un e-mail de dossier lisible dans
Mailpit ; elle se saute avec son motif si Mailpit est injoignable ou si le worker d'e-mails — lot B2 — n'est pas lancé).

### Ce que la garde contrôle : le serveur et le worker de test, pas seulement Playwright

L'app et le worker testés tournent dans des processus à part, et Next.js charge ses propres fichiers `.env*`. L'armement
(`armerBacASable`) applique donc la garde à `process.env` ET à ce que Next.js chargerait depuis les fichiers du dépôt,
dans les trois modes (`development`, `production`, `test`), avec la préséance de Next.js : variables du lanceur, puis
`.env.<mode>.local`, `.env.local` (jamais en `test`), `.env.<mode>`, `.env`. La lecture se fait depuis le dossier de lancement
(la racine du dépôt).

**Le serveur ET le worker DOIVENT être lancés depuis la racine du dépôt avec le même environnement que Playwright**, par exemple :

    export APPORTEUR_BAC_A_SABLE=1 SMTP_HOST=localhost SMTP_PORT=2525 DATABASE_URL=postgresql://…/axion_e2e
    pnpm dev &                                          # serveur
    npx tsx src/server/queue/worker.ts &                # worker (lot B2)
    npx playwright test -c tests/e2e/apporteurs-ui/outillage/playwright.config.ts

Un serveur ou un worker lancé autrement (autre dossier, autre shell, conteneur, variables posées seulement de son côté,
`dotenv` d'un autre chemin) **n'est pas couvert** par la garde. Il n'y a pas de sonde : aucune route de test n'existe pour
faire envoyer un e-mail de contrôle au serveur, et la garde n'en crée pas (aucun code de production modifié). Le contrôle
reste celui des fichiers et de l'environnement du lanceur ; une vraie protection à l'exécution exigerait du code de production.

Exhaustivité : `tests/unit/ci/bac-a-sable-n-envoie-rien.spec.ts` lit `src/env.ts` et échoue si une variable dont le nom contient
`TOKEN`, `KEY`, `SECRET`, `API_URL`, `WEBHOOK` ou `SMTP` n'est ni dans `SECRETS_REELS` ni dans la liste « sans envoi » (raison écrite par variable).

## Recette V10 (parcours 29 à 42) : préparée avant la mise en ligne

Un fichier par parcours, chacun à 390 et 1280 px : 29 dossier pilote seul · 30 accueil du premier jour · 31 accueil aguerri ·
32 Pour démarrer et menu · 33 Mes entreprises et déclaration · 34 commissions et factures · 35 statistiques · 36 kit et carte ·
37 Ma page web · 38 Mon compte · 39 console, liste · 40 console, fiche · 41 console, argent · 42 console, « Valider et publier ».
Contrôles automatiques à chaque page (`outillage/recette-v10.ts`) : aucun débordement, aucun texte interdit (liste de Will),
taille de texte ≥ 18 px côté espace et ≥ 15 px côté console.

    export APPORTEUR_BAC_A_SABLE=1 E2E_RECETTE_V10=1
    export BASE_URL=http://localhost:3000        # l'adresse visée (repli : E2E_BASE_URL)
    export E2E_ID_PILOTE=<UUID>                  # ou E2E_LIEN_PILOTE=/apporteur/dossier/<id>/<jeton>
    # serveur : APPORTEUR_ESPACE_V10_PILOTES=<le même UUID>, SANS APPORTEUR_ESPACE_V10_ENABLED ;
    #           APPORTEUR_CONSOLE_V10_ENABLED=true pour les parcours 39 à 42
    npx playwright test -c tests/e2e/apporteurs-ui/outillage/playwright.config.ts 29- 3 4

Un seul dossier d'essai : le 30 (premier jour) se joue avant le 31, qui lui ajoute une entreprise payée. Les parcours 37 (état
« en cours de validation ») et 42 (« Valider et publier ») demandent `E2E_LIEN_PAGE_EN_VALIDATION` et
`E2E_URL_CONSOLE_PAGE_A_VALIDER` ; sans eux ces tests se sautent avec leur motif. Le bouton « Valider et publier » n'est jamais cliqué.
Exemptions de taille de texte : la barre du bas de l'espace (14 px, charte § 14) et les légendes SVG.
