# Relecture du delta de la PR #4145 — alertes internes du régime appel

**Verdict : À CORRIGER**, pour une seule chose simple : un fichier `dump.rdb` a été versionné par erreur. Tous les autres points du verdict précédent sont levés ou acceptés par écrit. Il reste une réserve nouvelle, née du correctif du plafond.

**Tête relue : `a492fd639c`** (branche `claude/appel-alertes`, base `claude/appel-echeance`, dont la tête `c60bee7789` est bien incluse). J'ai relu seulement le commit `a492fd63`, en le comparant au verdict précédent (branche `verdict/4145`, tête relue alors `c12fe0d0`). Relecture seule : je n'ai rien modifié dans la PR.

## À corriger

### 1. `dump.rdb` versionné à la racine (nouveau, dans `a492fd63`)

`dump.rdb` (1 274 octets) est une sauvegarde Redis, écrite par un `redis-server` lancé depuis le dossier du dépôt pendant les tests. Il contient seulement des clés de test (`notif:envoi:envoye:alerte-urgente:appel-u1:l00` à `l19`) : aucun secret, aucune donnée personnelle. Mais c'est un binaire sans rapport avec la PR, dans un dépôt public. `.gitignore` ne l'exclut pas.

Correctif : `git rm dump.rdb`, puis ajouter `dump.rdb` à `.gitignore`. Pour les tests, lancer Redis avec `--save "" --dir <dossier temporaire>`.

## Points du verdict précédent

| Point précédent                                       | État                                   | Preuve                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bloquant 1** : demandes « de test » jamais alertées | **Levé**                               | `src/server/equipe/demandes/alertes-appel.ts:381-395` : seul `deletedAt: null` filtre. `soumissionsDeTest` n'est plus importé, et aucun nom ni e-mail n'est déchiffré. Le seul autre usage de `soumissionsDeTest` (`suivi-garde.ts:463`, déjà sur `main`) ne sert qu'au compteur de la pastille, pas à une alerte. Tests : unitaire « un client qui écrit « test » dans son nom est alerté » et Postgres « U1 … un nom « test » l'est ». Mutation qui rétablit l'exemption : **tuée** (1 test unitaire et 1 test Postgres rougissent). |
| **Bloquant 2** : conflit avec la base                 | **Levé**                               | `76411caa20` fusionne `claude/appel-echeance` ; la tête `c60bee7789` est ancêtre de `a492fd63`. `tsc --noEmit` ne rend aucune erreur sur `a492fd63`.                                                                                                                                                                                                                                                                                                                                                                                   |
| Réserve 1 : famine quand Telegram est en panne        | **Levée** (voir la réserve nouvelle A) | `:362-366` : un échec dont le repli est **déjà parti** ne compte plus dans les 15. Test « un échec dont le repli est déjà parti ne tient plus de place ». Mutation qui retire ce `return false` : **tuée**.                                                                                                                                                                                                                                                                                                                            |
| Réserve 2 : délai dépassé compté comme échec          | **Acceptée par écrit**                 | `:253-258` et en-tête `:22-26` : « au pire un e-mail en trop, jamais une alerte perdue ».                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Réserve 3 : Redis indisponible                        | Non traitée, comme convenu             | Doublon admis par `alerterUrgent`. Rien à ajouter.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Réserve 4 : `dejaSuivie` appelée avant la réservation | **Levée**                              | `alerte-telegram.ts:113` et `:128` : le texte peut être une fonction, appelée seulement après la réservation. `alertes-appel.ts:336`. Test « la recherche … n'a lieu qu'après la réservation ». Mutation qui recalcule le texte avant la réservation : **tuée**. Pour les autres appelants de `alerterUrgent`, rien ne change (ils passent une chaîne).                                                                                                                                                                                |
| Réserve 5 : 100 lignes lues par étape                 | Non traitée                            | À surveiller, comme avant.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Réserve 6 : U3 et le calendrier standard              | Non traitée                            | `:183` utilise toujours `minutesOuvreesEntre` de `heures-ouvrees`, comme `etat-rappel.ts`. Cohérent aujourd'hui.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Réserve 7 : double alerte U3                          | **Levée**                              | `:63-64` et `:180` : U3 ne lit que `appel_echu` et `appel_sans_offre`. Tests unitaire et Postgres. Mutation qui retire le filtre : **tuée** (1 test unitaire et 1 test Postgres).                                                                                                                                                                                                                                                                                                                                                      |
| Réserve 8 : aucun test sur Postgres                   | **Levée**                              | `tests/integration/apporteurs/alertes-appel-postgres.spec.ts` : 6 tests (U1 à U4, chemin JSON « déjà suivie », échecs comptés par demande et par étape).                                                                                                                                                                                                                                                                                                                                                                               |

## Réserves nouvelles

### A. Le plafond ne borne plus le nombre d'essais Telegram par passage (né du correctif de la réserve 1)

`alertes-appel.ts:391-396` et `:366` : une alerte dont le repli est déjà parti rend `false`. Elle ne compte donc pas, et la boucle continue. Pourtant, chaque passage tente encore Telegram pour elle (`envoyerBorne`, jusqu'à 10 s chacune, `:55`).

Avant le correctif, ces alertes comptaient : au plus 15 tentatives par passage. Aujourd'hui, pendant une panne de Telegram qui fait **attendre** (et non refuser tout de suite), un passage peut faire jusqu'à 400 tentatives (100 lignes × 4 étapes) de 10 s chacune. Avec 30 alertes anciennes en panne, un passage dure déjà 5 minutes, soit la période du cron.

Une panne « non configuré » rend tout de suite : elle n'est pas concernée.

Correctif proposé : ne pas compter ces alertes dans les 15, mais compter toutes les **tentatives** sous un second plafond. Par exemple `MAX_TENTATIVES_PAR_PASSAGE = 30`, incrémenté à chaque appel de `envoyerBorne`, avec `break` quand il est atteint. Les alertes jamais tentées passent en premier : trier les candidates en mettant d'abord celles sans échec, ou les traiter dans une première boucle.

### B. Le délai de 10 s couvre maintenant aussi la requête « déjà suivie »

Le texte est calculé dans `alerterUrgent`, donc à l'intérieur de la course à 10 s (`envoyerBorne`). Une base lente peut ainsi faire compter un échec pour une alerte qui partira ensuite : au pire un e-mail de repli en trop. C'est le même cas que la réserve 2 déjà acceptée. Il suffit de l'ajouter au commentaire d'en-tête.

## Ce qui a été joué (tête `a492fd639c`)

Environnement : Postgres 16 + pgvector, `prisma migrate deploy` sur une base locale jetable, Redis réel sur le port 6390 (sans sauvegarde sur disque), `NODE_OPTIONS=--max-old-space-size=13000`, `pnpm install`, `prisma generate`.

- `alertes-appel.spec.ts` + `alertes-appel-motifs.spec.ts` (Redis réel) : 24 sur 24.
- `alertes-reprise.spec.ts`, `alerte-telegram.spec.ts`, `alerte-urgente-fiable.spec.ts` : verts. Sans Redis, 21 tests sont sautés ; avec Redis, ils sont joués dans le lot précédent.
- `alertes-appel-postgres.spec.ts` sur Postgres réel : 6 sur 6.
- `tsc --noEmit` : aucune erreur. Prettier et ESLint sur les fichiers du commit : propres.
- Mutations (annulées ensuite), **4 tuées sur 4** :
  - exemption « test » rétablie ;
  - un repli déjà parti compte de nouveau dans le plafond ;
  - U3 lit tous les motifs ;
  - texte calculé avant la réservation.

**Non joués** : `pnpm pre-pr`, la fusion avec #4132 (pour celle-ci, voir `verdict/4132-final` : même conflit sur `prise-en-charge-societe.ts`, car #4145 porte la version de #4139), la CI.
