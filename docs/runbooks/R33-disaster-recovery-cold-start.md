# R33 — Disaster Recovery : remettre tout le site en ligne

- **Statut** : v2 (2026-07-11) — ADR 0032. Réécrit pour coller à la réalité déployée
  (v1 décrivait du PITR/age/bucket immuable jamais mis en place).
- **Périmètre** : perte de données, corruption, perte totale du VPS, ou compromission.
  Pour une simple panne région, voir **R31**.

## TL;DR — quelle voie choisir selon l'incident

| Scénario                                                    | Voie de recovery                                                        | RTO réaliste                                   |
| ----------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------- |
| Base corrompue / données effacées, VPS sain                 | Restaurer le dernier dump PG depuis R2 (§ Voie B, étape 2)              | 15 min – 1 h                                   |
| VPS mort (incident Hetzner, suppression, corruption disque) | **Restaurer le snapshot Hetzner du VPS entier** (§ Voie A)              | **~15-20 min**                                 |
| Hetzner ENTIER perdu (compte, région)                       | Reconstruire depuis R2 sur un hôte neuf (§ Voie B)                      | 1 – 3 h                                        |
| **Piratage / compromission**                                | Rebuild PROPRE + rotation secrets + restore données pré-hack (§ Voie C) | Heures (NE PAS restaurer le snapshot tel quel) |

## ⚠️ Le prérequis vital HORS système — **TROIS** passphrases, pas une

Sans elles, **aucun backup n'est déchiffrable**. À garder accessible hors du VPS
(gestionnaire de mots de passe + copie papier) :

| #   | Variable                       | Longueur | Ce qu'elle ouvre                                                                                                                              | Où                        |
| --- | ------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| 1   | `BACKUP_ENCRYPTION_PASSPHRASE` | 64       | **tout** Axion-IA : Postgres, fichiers, Docuseal, Plausible, secrets — en **AES-256** (`openssl enc -aes-256-cbc -salt -pbkdf2 -iter 100000`) | app `axion-ia`            |
| 2   | `BACKUP_ENCRYPTION_PASSPHRASE` | 43       | les **données** d'Axion Audit (`minio-*.tar.zst.gpg`) — en **GPG**                                                                            | app `axion-audit-staging` |
| 3   | `BACKUP_SECRETS_PASSPHRASE`    | 64       | le **coffre de secrets** d'Axion Audit (`secrets-*.coffre.gpg`) — en **GPG**                                                                  | app `axion-audit-staging` |

> 🔴 **Chacune n'ouvre QUE la sienne.** Établi le 2026-09-03 en déchiffrant les quatorze
> archives d'Axion Audit une par une : les sept archives de données ne cèdent qu'à la n°2,
> les sept coffres qu'à la n°3. Et **se tromper de phrase rend exactement le même message
> qu'une phrase perdue** (`bad decrypt`, ou un GPG muet) : en pleine reprise, l'erreur se
> lit comme « le coffre est faux ». Essayer les trois avant de conclure.

> 🔴 **La n°3 est invisible dans la couche `coolify/` de l'archive.** L'API Coolify la rend
> **vide** — comme 36 variables de l'instance, dont 22 sont en réalité renseignées. Elle
> n'existe que sous `runtime-env/`, capturée par le `printenv` des conteneurs. Chercher au
> mauvais endroit ferait conclure à tort qu'elle n'a jamais été sauvegardée.

Contrôle sans attendre le sinistre — les trois en une seule saisie :
`bash scripts/verifier-kit-bitwarden.sh`

Autres accès à avoir sous la main : compte **Cloudflare R2** (où vivent les backups), **GitHub** (code + image GHCR), **Cloudflare DNS**, **Hetzner** (snapshots + nouveau serveur), **Coolify** (ou ses creds API dans `.secrets/api-tokens.env`).

> ℹ️ La v1 mentionnait `SOPS_AGE_KEY` / `PGBACKREST_REPO1_CIPHER_PASS` / bucket immuable :
> **non applicable**. Les secrets sont chiffrés en AES avec `BACKUP_ENCRYPTION_PASSPHRASE`
> (pas age), le PITR pgBackRest n'a jamais été déployé, et il n'y a pas de bucket Object-Lock.

---

## Voie A — Restaurer le snapshot Hetzner (le plus rapide)

Le VPS entier (app + Postgres + volumes + config Coolify) est **snapshoté chaque jour** par
Hetzner (Backups auto activés, fenêtre 10-14 UTC). ⚠️ **Hetzner Cloud conserve 7
emplacements, et ce nombre n'est pas réglable** — la voie A ne remonte donc qu'à ~1
semaine. Au-delà, c'est R2 (voie B) qui porte l'historique : Postgres 7 jours + 4
semaines + 12 mois, fichiers et Docuseal quotidien + hebdo + mensuel, secrets 30 jours.

1. Console Hetzner Cloud → serveur `axionia-web` (id `130002660`) → onglet **Backups**.
2. Choisir le dernier snapshot **sain** (antérieur à l'incident si corruption/hack — cf. Voie C).
3. **Rollback** sur le serveur existant, OU créer un nouveau serveur depuis l'image backup.
4. Au boot : vérifier `docker ps` (tous les conteneurs healthy), puis `curl https://axion-ia.com/api/healthz`.
5. Si nouvelle IP → mettre à jour l'A record dans Cloudflare DNS.
6. Si le snapshot est antérieur au passage du rattrapage R34 : rechiffrer (voie B, **étape 3 bis**).

RTO typique ~15-20 min. **Perte de données** = tout ce qui s'est passé depuis le dernier
snapshot (jusqu'à ~24 h). Pour réduire, réappliquer par-dessus le dernier dump PG horaire (Voie B, étape 2).

---

## Voie B — Reconstruire depuis R2 (si Hetzner indisponible)

### Prérequis extensions Postgres

Le dump contient des colonnes `vector` (table `KnowledgeEmbedding`, pgvector) + `citext`/`pg_trgm`/
`unaccent`/`uuid-ossp`. Le Postgres cible **DOIT** avoir **pgvector** (image `pgvector/pgvector:pg16`,
pas `postgres:16-alpine`), sinon `pg_restore` échoue. Le drill CI mensuel le vérifie.

### Étape 0 — Hôte neuf

1. Nouveau VPS. Installer Docker + Compose. (Les outils `aws-cli`/`openssl` sont fournis par les
   conteneurs éphémères des scripts backup, pas besoin de les installer sur l'hôte.)
2. `git clone https://github.com/will383842/axion-ia.git`.

### Étape 1 — Secrets (débloque tout le reste)

```bash
# Lister + récupérer la dernière archive secrets
aws --endpoint-url "$R2_ENDPOINT" s3 ls s3://axion-ia-backups/secrets/ | sort | tail -1
aws --endpoint-url "$R2_ENDPOINT" s3 cp s3://axion-ia-backups/secrets/<archive>.tar.gz.enc .
# Déchiffrer (AES) + décompresser
openssl enc -d -aes-256-cbc -salt -pbkdf2 -iter 100000 \
  -pass env:BACKUP_ENCRYPTION_PASSPHRASE -in <archive>.tar.gz.enc | tar -xzf -
```

> 🔁 **Après une rotation de la phrase**, une archive ancienne s'ouvre avec la phrase précédente : la même
> commande avec `-pass env:BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE`.

> ⚠️ **`-iter 100000` n'est pas décoratif.** Ce runbook a documenté jusqu'au 2026-09-03 une
> commande sans cette option. `openssl -pbkdf2` retombe alors sur 10 000 itérations, dérive
> une autre clé, et le déchiffrement échoue — avec la bonne passphrase. En pleine reprise,
> ce seul mot manquant se lit comme « le coffre est faux ». La valeur doit rester celle de
> `encrypt_aes` dans `scripts/backup-lib.sh` ; si l'une bouge, l'autre aussi.

Contenu de l'archive (format du 2026-09-03, cf. son `README.txt`) :

| Chemin                             | Ce qu'on y trouve                                          |
| ---------------------------------- | ---------------------------------------------------------- |
| `coolify/applications-<uuid>.json` | variables de chaque application (site, worker, Docuseal)   |
| `coolify/services-<uuid>.json`     | variables des services (Plausible)                         |
| `coolify/databases-<uuid>.json`    | objet complet des bases, mot de passe et URL compris       |
| `coolify-envs.json`                | alias historique = variables du site                       |
| `runtime-env/<conteneur>.env`      | `printenv` réel de chaque conteneur, la vérité d'exécution |
| `INVENTAIRE.json`                  | carte uuid → nom                                           |

Réinjecter ces variables d'environnement dans Coolify (ou le `.env` de la stack), en
prenant `real_value` quand elle diffère de `value`.

> 🔑 **À vérifier AVANT d'en avoir besoin**, depuis n'importe quel poste :
> `bash scripts/verifier-coffre-secrets.sh` télécharge la dernière archive et demande la
> passphrase du coffre en frappe masquée. Vert = la reprise à froid est possible. C'est le
> seul contrôle qui distingue une phrase juste d'une phrase recopiée de travers, et il ne
> coûte qu'une minute. Le drill mensuel `restore-drill-monthly.yml` fait la même
> vérification côté CI, et le cron quotidien la refait depuis le VPS après chaque envoi.

### Étape 2 — Postgres (dump)

```bash
# Le plus récent = postgres/hourly/ (RPO ~1 h) ; sinon postgres/daily/
aws --endpoint-url "$R2_ENDPOINT" s3 ls s3://axion-ia-backups/postgres/hourly/ | sort | tail -1
# Restaurer via le script (télécharge + déchiffre + valide) :
bash scripts/backup-postgres-r2.sh --restore postgres/hourly/<dernier>.dump.gz.enc
# puis appliquer réellement :
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" <fichier .dump>
```

### Étape 3 — Stack applicative

```bash
# Via Coolify : pull image GHCR ghcr.io/will383842/axion-ia:latest (Dockerfile.coolify-pull)
# Les migrations tournent à l'entrypoint (prisma migrate deploy).
```

### Étape 3 bis — Rechiffrer la précision de santé des positionnements (RGPD art. 9)

⚠️ **Vaut pour les trois voies (A, B et C).** Un dump ou un snapshot **antérieur à la date du
passage du rattrapage R34** (consignée dans le journal de R34) fait **revenir en clair** la
précision de santé des anciens positionnements. Après toute restauration d'un tel état, une fois
le conteneur worker démarré avec la bonne `PII_ENCRYPTION_KEY` :

```bash
docker exec -it <worker> node_modules/.bin/tsx src/scripts/qualiopi/chiffrer-details-adaptation-positionnement.ts --appliquer
docker exec -it <worker> node_modules/.bin/tsx src/scripts/qualiopi/chiffrer-details-adaptation-positionnement.ts --verifier
```

Puis **Q1 = 0** (requête Q1 de `R34-rattrapage-chiffrement-details-adaptation.md`). Le script est
idempotent : sur un état déjà chiffré, il n'écrit rien.

### Étape 3 ter — Rejouer les effacements RGPD (dossier client, enregistrements des visios)

> Le rejeu refait aussi les e-mails écrits à la main neutralisés (`emails_manuels`) : le lancer depuis un conteneur qui contient F1b (sinon la valeur est inconnue du code). Un nombre `emailsManuelsIllisibles` > 0 (adresse indéchiffrable, ligne non touchée) se traite à la main.

⚠️ **Vaut pour les trois voies (A, B et C).** Un dump ou un snapshot pris **avant** un effacement
RGPD (art. 17, retrait d'accord, fin de conservation, purge du pilote) fait **revenir** ce qui avait
été effacé : paroles, faits, comptes rendus, nom d'une personne dans le dossier client. Le journal
`effacements_journal` (ajout seul, identifiants seulement) désigne chaque ligne à ré-effacer — mais
il vit dans la **même base** : le dump restauré ne contient que le journal d'avant le dump.

1. **AVANT de restaurer**, si l'ancienne base répond encore, sauver son journal **en INSERT
   idempotents** (un `COPY`, format par défaut, échouerait EN BLOC sur la première ligne déjà
   présente dans le dump restauré) et noter son nombre de lignes :
   `pg_dump --data-only --inserts --on-conflict-do-nothing -t effacements_journal "$DATABASE_URL" > /root/effacements_journal.sql`
   `psql "$DATABASE_URL" -Atc "SELECT count(*) FROM effacements_journal"` → noter **N_ancien**.
2. Restaurer (voie A, B ou C), puis réinjecter ce journal, **en s'arrêtant à la première erreur** :
   `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /root/effacements_journal.sql` (les lignes déjà
   présentes sont ignorées par `ON CONFLICT DO NOTHING`, les autres entrent). Puis
   `psql "$DATABASE_URL" -Atc "SELECT count(*) FROM effacements_journal"` doit valoir **au moins
   N_ancien**. Moins : la réinjection n'a pas tout passé — **ne pas continuer**, la cause est dans
   la sortie de `psql`. Sans cette comparaison, un journal non réinjecté donne un « Cibles
   revenues = 0 » à l'étape 5 qui est un FAUX vert.
3. **Demandes d'effacement et empreintes** (`email_oppositions` et `empreintes_interdites`), même
   principe que le journal, et **avant le rejeu**, qui les lit pour remettre à l'écart les e-mails
   reçus « non rangés ». Sans elles, « Écrire un e-mail » pourrait aussi écrire de nouveau à une
   personne effacée après le dump.

   AVANT de restaurer, sauver les deux tables, puis les marques posées sur les oppositions
   (`ON CONFLICT DO NOTHING` garde la ligne du dump : une marque posée après lui serait perdue) :

```bash
pg_dump --data-only --inserts --on-conflict-do-nothing -t email_oppositions "$DATABASE_URL" > /root/email_oppositions.sql
pg_dump --data-only --inserts --on-conflict-do-nothing -t empreintes_interdites "$DATABASE_URL" > /root/empreintes_interdites.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -Atc "SELECT format('UPDATE email_oppositions SET effacement_demande_le = COALESCE(effacement_demande_le, %L), crm_interdit_le = COALESCE(crm_interdit_le, %L) WHERE email_hash = %L;', effacement_demande_le, crm_interdit_le, email_hash) FROM email_oppositions WHERE effacement_demande_le IS NOT NULL OR crm_interdit_le IS NOT NULL" > /root/email_oppositions_marques.sql
# Les quatre nombres à noter :
psql "$DATABASE_URL" -Atc "SELECT (SELECT count(*) FROM email_oppositions), (SELECT count(*) FROM email_oppositions WHERE effacement_demande_le IS NOT NULL), (SELECT count(*) FROM empreintes_interdites), (SELECT count(*) FROM empreintes_interdites WHERE nature = 'effacement' AND levee_le IS NULL)"
```

APRÈS la restauration, dans cet ordre :

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /root/email_oppositions.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /root/email_oppositions_marques.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /root/empreintes_interdites.sql
```

Relancer la requête des quatre nombres : chacun doit valoir **au moins** celui noté. Moins : **ne pas
continuer**. Une trace levée ou reposée après le dump garde l'état du dump : si le quatrième nombre
diffère, reprendre ces traces une à une.

4. Rejouer, dans le conteneur worker :

```bash
# s'il n'est pas dans l'image : docker cp scripts/rgpd-rejouer-effacements.ts <worker>:/app/scripts/
docker exec -it <worker> node_modules/.bin/tsx scripts/rgpd-rejouer-effacements.ts             # à blanc : compte
docker exec -it <worker> node_modules/.bin/tsx scripts/rgpd-rejouer-effacements.ts --appliquer # ré-efface
```

5. Relancer **à blanc** : « Cibles revenues » doit valoir **0**, et « Empreintes d'effacement lues » ne
   doit pas valoir 0 si une demande d'effacement a déjà été reçue (sinon le 3 n'a pas été fait). Le
   script est idempotent et n'affiche que des nombres. Il compte : faits, citations, segments, comptes rendus (supprimés
   de nouveau si l'effacement d'origine était une suppression, vidés sinon), personnes, leurs
   participations, les questions qu'on leur a adressées, leurs e-mails de suivi, leurs rôles
   dans les projets, les envois Zoho écrits à la main restant à neutraliser (`emails_zoho_envoyes`,
   par l'empreinte des adresses de la personne effacée), les e-mails reçus « non rangés » à remettre à
   l'écart (`emails_non_ranges`, comptés aussi à part), et les données du pilote. Ces e-mails se
   retrouvent, **avec ou sans fiche personne**, par trois sources : les adresses des personnes effacées du
   journal, la marque « effacement demandé » de `email_oppositions`, et les empreintes de nature
   `effacement` non levées posées par l'effacement ciblé par adresses (`cible_adresses`). Seuls les messages
   reçus **avant** la demande sont écartés. Une opposition simple n'écarte rien, ni la trace d'un autre geste
   (suppression d'une candidature, d'une demande, d'un stagiaire, ménage) ; aucune ligne n'est supprimée.
   La ligne « laissés visibles » compte les e-mails de ces personnes qui n'ont pas été écartés : les regarder,
   puis, si la personne avait bien demandé l'effacement, faire Conformité RGPD › « Mettre une adresse à l'écart ».
6. Laisser tourner la **purge de nuit** (`retention-purge-worker.ts`) : elle recalcule les
   échéances de conservation sur les dates restaurées et ré-efface ce qui était échu, y compris
   les questions et e-mails de suivi des dossiers échus, que le journal ne liste pas ligne à ligne.

⚠️ Angles morts déclarés :

- si l'ancienne base est détruite (le 1 impossible), les effacements postérieurs au dump ne
  peuvent pas être rejoués par ce moyen : ils sont à refaire à la main, à partir des demandes
  reçues sur contact@axion-ia.com ;
- une personne effacée **sans fiche personne** (rendez-vous resté « à classer », retrouvée par
  sa seule empreinte d'adresse) n'est pas journalisée comme personne : son **nom affiché** dans la
  participation revient. Ses paroles et ses faits, journalisés, repartent. À refaire à la main
  depuis la demande d'effacement reçue ;
- les **autres mises à l'écart** faites par une demande d'effacement ne passent pas par le journal et ne
  sont pas rejouées : abonnement à la lettre, contacts de la page guide, rapports avant audit, accès à
  l'espace client, lien « présenté par ». Pour chaque demande reçue après le dump, refaire le geste
  Conformité RGPD › « Mettre une adresse à l'écart », sans risque s'il est répété ;
- si `email_oppositions` et `empreintes_interdites` n'ont pas pu être sauvées (3), les e-mails « non
  rangés » des personnes sans fiche dont la demande est postérieure au dump reviennent dans la liste : le
  même geste les remet à l'écart ;
- un effacement fait par la seule fonction `eraseEmailTracesForEmail` (aucun appelant dans le site) écarte les
  e-mails « non rangés » sans laisser de trace : il n'est pas rejoué. Une adresse effacée deux fois par
  l'effacement ciblé garde la date de la première : les messages reçus entre les deux sont « laissés visibles » ;
- une **purge du pilote** qui n'avait trouvé ni rencontre, ni projet, ni personne n'a laissé
  aucune ligne au journal : les faits et questionnaires de la fiche de test ne sont pas rejoués.
  Ce sont des données de test : relancer la purge du pilote suffit ;
- les **envois Zoho écrits à la main** (`emails_zoho_envoyes`) sont neutralisés (objet et extrait
  vidés, jamais supprimés) et journalisés dans `effacements_journal` : le rejeu les retrouve par leur
  identifiant, et par les adresses des personnes effacées du journal encore présentes en base. Une ligne
  neutralisée avant l'existence de cette journalisation, pour une personne sans fiche, n'est retrouvée
  par aucune des deux voies : refaire l'effacement à la main depuis la demande reçue.

### Étape 4 — Données annexes (chacune : télécharger → déchiffrer AES → restaurer dans le volume)

- **Fichiers utilisateurs** : `files/daily/*.tar.gz.enc` → détar dans les volumes `cv-storage`,
  `console-docs` et le bind `/var/data/reviews-media`.
- **Docuseal** (signatures) : `docuseal/daily/*.tar.gz.enc` → détar dans le volume docuseal.
- **Plausible** (non bloquant) : `plausible/pg/*` + `plausible/ch/*`. Trois points, vérifiés le 2026-12-28 :
  - Postgres : utiliser le `pg_restore` de l'image `postgres:16-alpine`. Une version 17 ou plus récente
    affiche une erreur `transaction_timeout` sur un serveur 16 (sans perte de données).
  - ClickHouse : dans `ch_schema.sql`, le mot de passe des trois dictionnaires est masqué par ClickHouse.
    **Avant** de créer les objets, remplacer `PASSWORD '[HIDDEN]'` par le mot de passe du nouveau serveur
    (coffre de secrets). Sinon `events_v2` et `sessions_v2` refusent toute ligne (code 516), restaurées ou
    nouvelles. Suivre l'ordre de `ch_tables.txt` : `scripts/restore-plausible-clickhouse-test-r2.sh`
    montre les gestes exacts.
  - ClickHouse : les fonctions SQL créées par Plausible (`acquisition_channel*`,
    `createCustomEventArray`) ne sont pas dans la copie. Elles ne contiennent aucune donnée et la
    restauration s'en passe, mais une future migration de Plausible peut les attendre.
- **Redis** : non sauvegardé (files reconstructibles) — rien à restaurer.

### Étape 5 — DNS + vérifs

1. Cloudflare → pointer `axion-ia.com` vers la nouvelle IP.
2. `curl https://axion-ia.com/api/healthz` ; `/fr` → 200 ; admin accessible.
3. Redéposer les wrappers cron `/opt/axion-ia/run-*-backup.sh` + le crontab (cf. `_AUDIT/CRON-VPS-INVENTORY.md`).

---

## Axion Audit — l'autre projet sur le même serveur

Il partage le VPS et rien d'autre : ses propres sauvegardes, son propre service, ses propres
passphrases (n°2 et n°3 ci-dessus). Un sinistre les touche tous les deux ; une reprise les
traite séparément. **La voie A les restaure d'un coup** — c'est le serveur entier.

Audité le 2026-09-03 depuis le VPS. Ce qu'il a, et qu'Axion-IA n'a pas :

- un **service de sauvegarde permanent** (pas un cron) : passe quotidienne à 02:30 UTC,
  chiffrement GPG, vérification par empreinte, alerte Telegram. Il n'y a donc **rien à
  redéposer dans `/opt/axion-ia/`** pour lui : son service repart avec sa pile ;
- **pgbackrest** — la restauration à un instant précis, jamais déployée côté Axion-IA
  (cf. la décision de juillet 2026) : sauvegarde complète + incréments quotidiens, répliqués ;
- un **bucket séparé** : `axion-audit-backups`, préfixe `staging/`. Rétention 7 quotidiennes
  - 4 hebdomadaires + 3 mensuelles.

Restaurer une archive de données :

```bash
gpg --batch --pinentry-mode loopback --passphrase "<passphrase n°2>"   -d minio-<date>.tar.zst.gpg | tar --zstd -xf -
```

Son coffre de secrets (`*.coffre.gpg`) : même commande avec la **n°3**, et **pas de `tar`**
derrière — le contenu est compressé en zstd seul, pas archivé.

> ⚠️ **Le point faible commun aux deux projets** : une seule destination hors serveur,
> Cloudflare R2. Le service d'Axion Audit le signale lui-même dans ses journaux, et sa
> propre spécification en exige deux — R2 indisponible (compte suspendu, jeton révoqué,
> panne) ne laisserait que le VPS, c'est-à-dire la machine que ces sauvegardes protègent.
> Les deux projets ont déjà les variables `*_STORAGEBOX_*` prêtes à recevoir une Storage
> Box Hetzner ; **aucune n'est configurée au 2026-09-03** (ni identifiants, ni clé d'hôte).

---

## Voie C — Piratage / compromission (⚠️ NE PAS restaurer le snapshot tel quel)

Restaurer un snapshot compromis ré-installe la porte dérobée. Procédure :

1. **Isoler** : couper l'accès public (Cloudflare en « Under Attack » / pause DNS), ne PAS détruire
   le serveur compromis (preuves), snapshoter l'état pour analyse.
2. **Hôte propre** : nouveau VPS, image système fraîche (PAS un backup Hetzner du serveur hacké).
3. **Rotation de TOUS les secrets** avant de remonter : `BACKUP_ENCRYPTION_PASSPHRASE`, `AUTH_SECRET`,
   mots de passe Postgres, clés API (Anthropic/OpenAI/Cloudflare/Hetzner/R2/Docuseal…), `GH_DISPATCH_TOKEN`,
   `PII_ENCRYPTION_KEY`. Consigner dans `_AUDIT/SECRETS-ROTATION-LOG.md`.
   ⚠️ Changer `AUTH_SECRET` rend inutilisables **tous les codes de secours 2FA** (leur empreinte dépend
   de ce secret). Après la remontée : chaque administrateur se connecte avec son téléphone puis
   régénère ses codes (« Régénérer mes codes ») ; s'il a perdu son téléphone, un autre `super_admin`
   réinitialise sa 2FA, ou on utilise le script de secours.
4. **Restaurer uniquement les DONNÉES** (pas le système) depuis un backup **antérieur à l'intrusion** :
   suivre Voie B étapes 2-4 en choisissant un dump daté d'avant la compromission.
5. Rebuild l'image applicative depuis un commit Git vérifié (revue du diff récent).
6. Remonter le DNS seulement après vérification. RTO = heures, pas minutes — c'est normal et voulu.

---

## Post-incident

- Mesurer et noter le RTO réel dans `_AUDIT/PG-RESTORE-DRILL-LOG.md`.
- Vérifier que tous les cron backups tournent (`crontab -l` sur le nouvel hôte).
- **À faire au moins une fois (non encore répété)** : un drill de restauration COMPLET (Voie A ou B
  de bout en bout) pour valider les RTO ci-dessus. Le drill CI mensuel ne teste que le dump Postgres.
