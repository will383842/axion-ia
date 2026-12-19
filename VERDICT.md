BON AVEC RÉSERVES

# Relecture #4097 — alerte Telegram fiable (tête 17c9987d)

Relecteur Sonnet. PR non modifiée. Relue à la tête `17c9987de1` (3 commits : suivi des échecs, clôture silencieuse, alerte urgente à deux clés).

## Contrôles

| Contrôle | Résultat |
| --- | --- |
| prettier --check (8 fichiers touchés) | vert |
| eslint (8 fichiers touchés) | vert, 0 message |
| tsc --noEmit (arbre complet, `prisma generate` fait) | 0 erreur |
| vitest `alerte-urgente-fiable`, `alertes-reprise`, `suivi-echecs-alertes` | 48/48 verts |
| vitest large (`src/server/notifications`, `src/server/equipe/demandes`, `src/features/apporteurs-reseau`) | NON CONCLUANT : premier passage lancé avant `prisma generate` (215 fichiers en échec d'import, sans rapport avec la PR) ; le second n'a pas rendu de sortie lisible. À laisser à la CI. |
| 7 mutations sur `dedup.ts` / `alerte-telegram.ts` | 7 tuées sur 7 (détail ci-dessous) |

Mutations (chacune rejouée sur `alerte-urgente-fiable.spec.ts`, puis annulée) :
1. `SET … NX` sans `NX` : 3 tests rouges (deux passages simultanés, mort simulée).
2. Libération par `DEL` sans comparer la valeur : 2 rouges (« passage lent ne supprime pas la clé d'un autre »).
3. `silencieux ?? true` : 1 rouge (« sonne par défaut »).
4. Clé « envoyé » posée aussi sur échec : 1 rouge.
5. TTL « envoyé » 7 j → 1 j : 1 rouge.
6. TTL « en cours » 120 s → 1200 s : 4 rouges.
7. `non_configure` rendu `echec` : 1 rouge.

## Ce qui est conforme (preuve : `src/server/notifications/dedup.ts`, `alerte-telegram.ts`)

- Clé « en cours » : `SET … EX 120 NX`, valeur = `crypto.randomUUID()` par passage ; libérée par script Lua « supprimer si égal » seulement. Un passage lent ne retire jamais la clé d'un autre.
- Clé « envoyé » : 7 jours, posée par `conclureEnvoi` uniquement après `sendTelegramRaw === true`. Sur échec : `libererEnvoi`, pas de clé « envoyé ».
- Cinq résultats `envoye | deja_envoye | en_cours | non_configure | echec`, tous couverts. `non_configure` est rendu AVANT toute réservation (rien à libérer).
- `silencieux ?? false` : l'alerte sonne par défaut.
- Rien n'est jamais levé : `try/catch` global, libération en `catch`.
- Redis en panne ou adresse stub : `reserverEnvoi` rend `sans_garde` (l'alerte part, doublon possible, jamais de perte). Le timeout Telegram (3 s, un seul nouvel essai après `retry_after` ≤ 5 s) reste très en dessous des 120 s : pas de doublon par lenteur normale.
- Deux processus : lecture « envoyé » → `SET NX` → relecture « envoyé » ; un seul gagne, l'autre reçoit `en_cours` ou `deja_envoye` (test « deux passages simultanés »).
- Aucune donnée personnelle ajoutée : journal et Sentry ne portent que le nom d'étape et le résultat ; la clé et le texte ne sont jamais journalisés. Aucun import lourd au worker : `dedup.ts` reprend `redis` déjà présent ; `alerte-telegram.ts` n'ajoute que des fonctions de `dedup` ; `suivi-echecs-alertes.ts` importe Telegram/dedup/routing en paresseux.
- `isDuplicate` et `libererDedup` ne sont pas touchés par le diff ; `alerterUrgent` n'a aucun appelant dans le dépôt (non branchée).

## Constats

### R1 — Le périmètre dépasse « alerte urgente » : « appelants existants inchangé » est faux pour le passage des demandes (réserve)
Le diff touche aussi `alertes-reprise.ts`, `apporteur-crons-worker.ts` et ajoute `suivi-echecs-alertes.ts` (153 lignes) : le passage `demandes-alertes` signale désormais ses erreurs à Sentry, compte les échecs de suite et écrit dans le salon « Incidents » au 3e échec, et `passerReprise` reçoit le `job`. Le comportement d'envoi vers le salon Clients est resté le même (mêmes conditions `sans_fenetre` / `phase === "alerte"`, mêmes tests verts), mais ce n'est pas « inchangé ». Correction : soit le dire dans la description de la PR, soit scinder en deux PR ; sinon rien à changer au code.

### R2 — Doublon résiduel connu, à écrire dans le commentaire d'`alerterUrgent` (réserve, texte seulement)
Si le worker meurt APRÈS l'envoi Telegram et AVANT `conclureEnvoi`, ou si Redis tombe entre l'envoi et la pose de « envoyé », la clé « en cours » expire en 120 s et l'alerte repart : deux messages. C'est le compromis voulu (« jamais de perte »), mais l'en-tête de `alerterUrgent` dit « ne doit pas se perdre » sans nommer le doublon. Correction : ajouter « un doublon est possible après un arrêt entre l'envoi et la confirmation ; jamais de perte ».

### R3 — Redis en panne testé sur un faux client seulement (réserve mineure)
Tous les tests utilisent un Redis simulé. Avec le vrai `ioredis` (`maxRetriesPerRequest: 3`, `lazyConnect`), la première commande échoue après quelques tentatives (de l'ordre de 1 à 3 s) puis `reserverEnvoi` rend `sans_garde` ; ce n'est pas bloquant, mais un test de la durée maximale d'un passage avec Redis coupé n'existe pas. Correction possible : un test d'intégration (ou une note) bornant cette latence ; non bloquant.

### R4 — Libération pas atomique avec la pose de « envoyé » (information, aucune correction exigée)
`conclureEnvoi` pose « envoyé » puis retire « en cours » : si le retrait échoue, « en cours » expire seul (120 s) alors que « envoyé » protège déjà. Ordre correct.

## Verdict

Les cinq résultats, les deux clés, le jeton unique, le silence par défaut, le repli Redis et l'absence de donnée personnelle sont prouvés par code et par 7 mutations tuées. Fusionnable après correction du texte (R1, R2) ; R3 facultatif.
