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

- `SMTP_HOST` n'est pas local (`localhost`, `127.0.0.1`, `mailpit`) ;
- un identifiant ou jeton réel est posé : `SMTP_USER`, `SMTP_PASS`, `ZEPTOMAIL_*`, `ZOHO_MAIL_*`, `CALENDLY_API_TOKEN`,
  `DOCUSEAL_API_KEY`, `DOCUSEAL_WEBHOOK_SECRET`, `SITE_SYNC_HMAC_SECRET`, ou `CRM_SYNC_URL` non local ;
- `DATABASE_URL` n'est pas locale, ou son nom de base ne contient pas `e2e`, `test` ou `bac` ;
- un destinataire annoncé n'est pas en `@exemple.invalid` (second argument).

Garde : `tests/unit/ci/bac-a-sable-n-envoie-rien.spec.ts`. Spec : `00-mailpit.spec.ts` (un e-mail de dossier lisible dans
Mailpit ; elle se saute avec son motif si Mailpit est injoignable ou si le worker d'e-mails — lot B2 — n'est pas lancé).
