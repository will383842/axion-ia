# Scripts de sauvegarde VPS (`/opt/axion-ia/`)

Copie **versionnée** des scripts d'orchestration de sauvegarde qui tournent sur le VPS
de production (`178.105.55.15`), déployés manuellement dans `/opt/axion-ia/` et déclenchés
par le crontab `root`. Avant ce dossier, ces scripts n'existaient **que** sur le serveur :
en cas de reconstruction du VPS, ils étaient perdus. Ils sont ici pour la traçabilité et
la reprise après sinistre. Voir `docs/adr/0032-backup-dr-extension-pitr-immutability.md`.

> ⚠️ **Ces fichiers ne sont pas exécutés depuis le repo.** Ils sont la source de vérité
> versionnée ; la copie qui tourne est dans `/opt/axion-ia/` sur le VPS. Toute modif doit
> être appliquée **aux deux endroits** (voir « Redéploiement » plus bas).

## Contenu

| Fichier                         | Rôle                                                                                                                                                                                                                                                                                                                                                                             | Cron (UTC)                                 |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `run-pg-hourly-backup.sh`       | Dump Postgres applicatif → R2 `postgres/hourly/` (RPO ~1 h)                                                                                                                                                                                                                                                                                                                      | `20 * * * *`                               |
| `run-r2-backup.sh`              | Dump Postgres daily/weekly/monthly → R2 (auto-pull `backup-postgres-r2.sh`) ; le daily est aussi copié dans `axion-ia-backups-base-immutable` (verrou 35 j), contrôlé par `nightly.yml`                                                                                                                                                                                          | `0 3` / `0 4 dim` / `0 5 1er`              |
| `run-files-backup.sh`           | tar chiffré des volumes fichiers (CV, console-docs, avis, banque d'images — hors `.import-tmp` —, images de la console éditoriale `/var/data/editorial-media` et PDF des guides `/var/data/guides-reseau`, retrouvés par `docker inspect` ; un chemin non monté est sauté). Installation : workflow `vps-installer-sauvegarde-fichiers.yml` → R2 `files/{daily,weekly,monthly}/` | `15 4 * * *` · `30 4 * * 0` · `30 5 1 * *` |
| `run-secrets-backup.sh`         | Archive chiffrée des secrets/env de **toute l'instance** Coolify → R2 `secrets/` (rétention 30)                                                                                                                                                                                                                                                                                  | `0 2 * * *`                                |
| `run-storagebox-mirror.sh`      | **Seconde destination hors serveur** : recopie R2 → Hetzner Storage Box (Axion-IA + Axion Audit). Le mot de passe est LU dans `/opt/axion-ia/.storagebox-password` (600), jamais interpolé.                                                                                                                                                                                      | `30 5 * * *`                               |
| `verifier-miroir-storagebox.sh` | **Controle** du miroir : fichiers presents hors site, plus gros >= 10 Mo, dernier passage < 30 h. Lu par le workflow `surveillance-miroir-storagebox.yml`, qui tourne DEPUIS GITHUB et ouvre une issue si ca casse.                                                                                                                                                              | appele, pas planifie                       |
| `run-docuseal-backup.sh`        | Dump Docuseal → R2 `docuseal/{daily,weekly,monthly}/`                                                                                                                                                                                                                                                                                                                            | `45 2 * * *` · `50 4 * * 0` · `50 5 1 * *` |
| `run-plausible-backup.sh`       | Dump Plausible PG + ClickHouse → R2 `plausible/pg/daily/` + `plausible/ch/daily/`                                                                                                                                                                                                                                                                                                | `30 3 * * *`                               |
| `run-backup-digest.sh`          | **Bilan quotidien Telegram unique** : lit R2, vérifie fraîcheur par composant                                                                                                                                                                                                                                                                                                    | `30 6 * * *`                               |
| `crontab.snapshot.txt`          | Snapshot du crontab `root` (référence)                                                                                                                                                                                                                                                                                                                                           | —                                          |

## Notifications Telegram (2026-07-11)

Historiquement chaque run envoyait un ping Telegram « OK » → ~28 messages/jour (dont 24 du
backup horaire). Réduit à **1 seul message par jour** :

- Les 4 wrappers « inline » (`pg-hourly`, `files`, `secrets`, `docuseal`) ont leur ligne
  de succès `notify_telegram "OK…"` commentée (`#DIGEST-SILENCED`). Ils **gardent** les
  variables `TELEGRAM_*` → les **alertes d'échec** (`record_fail` 🔴) restent en temps réel.
- `run-plausible-backup.sh` transmet de nouveau `TELEGRAM_*`, avec `TELEGRAM_SUCCES=non` :
  les échecs préviennent, une réussite reste silencieuse.
- `run-r2-backup.sh` les transmet de nouveau depuis le 2026-12-28, pour que la seconde copie
  quotidienne puisse prévenir. `backup-postgres-r2.sh` envoie aussi un message à chaque
  sauvegarde réussie (quotidienne, hebdomadaire, mensuelle). Variables absentes : silence.
- `run-backup-digest.sh` envoie le bilan à 08 h 30 Paris (06 h 30 UTC).

> ⚠️ **Piège prefixes R2 Plausible** : la sauvegarde atterrit dans `plausible/pg/daily/`
> **et** `plausible/ch/daily/`, jamais `plausible/daily/`. Le digest vérifie les deux.

## Un échec se voit toujours (2026-12-28)

- **Arrêt inattendu** : chaque script pose `trap signaler_sortie EXIT` (`backup-lib.sh`). Une commande
  ratée laisse un compte rendu « échec » dans la console et un message 🔴, avec l'étape en cause.
- **Préparation du conteneur ratée** (paquets, téléchargement) : `demarrage_rate` envoie un message
  avec `wget`, déjà présent dans l'image. Pas de compte rendu console à ce stade.
- **Copie horaire** : la console n'a pas de type « horaire ». L'échec part sous le type quotidien, avec
  la raison « copie horaire, … » ; une réussite n'est envoyée qu'au retour à la normale.
- **Plausible** : base et visites sont rapportées séparément. Après un échec, jamais de « 🟢 OK ».
- **Miroir Storage Box** : une liste vide ou illisible compte comme un échec, un message part, et
  `verifier-miroir-storagebox.sh` lit le résultat du dernier passage, pas seulement sa date.

Limite : conteneur de l'application absent ou réseau coupé, rien ne peut partir du serveur. Restent
le bilan de 06 h 30 (s'il arrive) et la surveillance depuis GitHub.

Verrouillé par `tests/unit/ci/sauvegardes-echecs-visibles.spec.ts`.

## Ce qui a changé le 2026-09-03 (reprise à froid)

Trois défauts mesurés en auditant le scénario « Coolify tombe » :

1. **`run-secrets-backup.sh` ne sauvegardait que le site.** Il n'interrogeait que
   `/applications/$COOLIFY_APP_UUID/envs`. Manquaient le `SECRET_KEY_BASE` de Docuseal —
   sans lui la base Docuseal restaurée est illisible —, les variables propres au worker,
   les identifiants des bases et ceux de Plausible. Il énumère désormais les trois familles
   de ressources Coolify et joint le `printenv` de chaque conteneur vivant. Il **refuse
   d'envoyer** une archive amputée, et **se relit depuis R2** après chaque envoi : la
   restauration des secrets est prouvée tous les jours, et remontée comme `RestoreDrill`.
2. **Aucune profondeur au-delà de 14 jours pour les fichiers.** `files/` n'avait qu'un
   palier quotidien (14 objets) et `docuseal/` qu'un quotidien (24). Or Hetzner ne conserve
   que **7** emplacements de snapshot — nombre non réglable. Une suppression repérée après
   trois semaines n'était donc plus récupérable nulle part, pour des pièces dont la
   rétention légale est de cinq ans. D'où les paliers hebdo et mensuel ajoutés ci-dessus.
3. **L'alerte « CASCADING FAIL » ne pouvait pas se déclencher.** Elle n'escalade qu'à
   partir de **deux** échecs consécutifs, mais le compteur vivait dans le conteneur
   éphémère : il repartait de zéro à chaque exécution et valait donc 1 pour l'éternité.
   Une sauvegarde pouvait échouer toutes les nuits sans qu'aucune escalade ne parte.
   Les **six** wrappers montent désormais `/var/lib/axion-backup` et passent
   `FAIL_COUNT_DIR` (ou `FAIL_COUNT_FILE` pour `run-r2-backup.sh`, qui redéfinit
   `record_fail`). Au passage, `backup-lib.sh` calcule le chemin **à l'appel** et non au
   `source` : `backup-plausible.sh` bascule sur `plausible_clickhouse` après avoir sourcé,
   si bien que ses échecs ClickHouse comptaient dans le compteur de Postgres.
   Verrouillé par `tests/unit/ci/compteur-de-fails-survit-au-conteneur.spec.ts`.

> ⚠️ **Ordre de déploiement.** Les wrappers tirent `backup-lib.sh` depuis `main` à chaque
> exécution. `FAIL_COUNT_DIR` n'existe donc qu'une fois la PR fusionnée : déployer les
> wrappers sur le VPS **après** la fusion, pas avant.

## Sécurité

Aucun secret n'est en dur : chaque script lit les variables (`R2_*`, `DATABASE_URL`,
`BACKUP_ENCRYPTION_PASSPHRASE`, `TELEGRAM_*`) **au runtime** via
`docker exec <app> printenv …`. Les noms de conteneurs Coolify ne sont pas des secrets.

## Redéploiement (VPS)

```bash
# depuis un checkout du repo, copier vers le VPS puis rendre exécutable
scp scripts/vps/run-*.sh axion-prod:/opt/axion-ia/
ssh axion-prod 'chmod +x /opt/axion-ia/run-*.sh'
# le crontab root reste géré à la main : cf. crontab.snapshot.txt (crontab -e)
```

À recopier après la fusion du lot « seconde copie de la base » (2026-12-28) :
`run-r2-backup.sh`, `run-pg-hourly-backup.sh` et `run-files-backup.sh`.

À recopier après la fusion du lot « échecs visibles » (2026-12-28) : les neuf `run-*.sh` de
sauvegarde, de bilan et de miroir, et `verifier-miroir-storagebox.sh`.

Restauration / drill : voir `docs/runbooks/` (R33 disaster recovery) et
`_AUDIT/RUNBOOK-PG-RESTORE-DRILL-2026-05-16.md`.

## Le miroir Storage Box — deux pieges deja payes

Ce script a ete depose sur le VPS le **2026-09-03** et n'a **jamais tourne une
seule fois** avant le 2026-09-14. Il n'etait ni versionne, ni planifie, et il
portait un defaut qui l'empechait de s'authentifier. Trois absences pour un
seul resultat : la seconde destination hors serveur n'existait pas, alors que
tout laissait croire le contraire.

### 1. `-b -` desactive l'authentification par mot de passe

`sftp -b -` implique le mode batch, qui refuse toute saisie de mot de passe —
y compris celle que `sshpass` fournit. Le script ne pouvait donc PAS fonctionner,
quel que soit le secret. Mesure du 2026-09-14, meme mot de passe, trois formes :

| Forme                                                            | Resultat  |
| ---------------------------------------------------------------- | --------- |
| document en ligne (methode de `verifier-sauvegarde.sh` cote CRM) | ✅ OK     |
| `-b -` seul                                                      | 🔴 refuse |
| `-b -` + `-o BatchMode=no`                                       | ✅ OK     |

🔑 Le symptome est un **« Permission denied »**, c'est-a-dire exactement ce
qu'affiche un mauvais mot de passe. On peut donc y perdre des heures a chercher
du cote du secret ou du fournisseur. C'est arrive deux fois : l'en-tete du
script raconte deja une demi-heure perdue a croire a un blocage Hetzner.

### 2. Lire un secret d'un `.env` en le DECOUPANT le corrompt

Le `.env` du CRM est en fins de ligne Windows et la valeur est entre guillemets.
`grep | cut | tr -d '"'` rend **15 caracteres** la ou la valeur en fait **13**.
La bonne facon est celle des scripts du CRM :

```sh
set -a; source <(grep -E '^SB_' /opt/axion-crm-pro/.env); set +a
```

⚠️ Un mot de passe corrompu et un mot de passe faux rendent le meme message.
Un controle de LONGUEUR avant usage distingue les deux en une seconde.

### Pourquoi l'echec serait SILENCIEUX

`run-backup-digest.sh` n'interroge que R2 (`aws s3 ls`) : un miroir mort laisse
le bilan quotidien tout vert. Le tableau de bord est indexe par COMPOSANT et ne
connait aucune entree `storagebox`. **Tant qu'une garde externe n'existe pas,
seul le journal `/var/log/storagebox-mirror.log` dit la verite** — le relire
apres tout changement touchant la Storage Box.

### La surveillance — et pourquoi elle ne tourne PAS sur le VPS

`.github/workflows/surveillance-miroir-storagebox.yml` s'execute **depuis
GitHub**, chaque jour a 07:00 UTC, 1 h 30 apres le miroir. Il ouvre une issue
quand le controle echoue.

🔑 Une surveillance hebergee sur la machine qu'elle surveille meurt avec elle :
serveur eteint, disque plein, SSH casse — et la garde se tait exactement quand
elle devrait crier. Ici un VPS injoignable fait **echouer** le job (`ssh` sort
en 255, distingue du code du script), donc ouvre une issue. **L'absence de
signal est traitee comme un signal.**

Le controle a ete **prouve rouge dans quatre directions** avant d'etre branche,
le 2026-09-14 : trop vieux, trop petit, rien hors site, secret absent. Les deux
seuils sont surchargeables pour pouvoir rejouer ces preuves :

```sh
bash /opt/axion-ia/verifier-miroir-storagebox.sh              # doit passer
SEUIL_AGE_H=0        bash /opt/axion-ia/verifier-...sh        # doit echouer
SEUIL_TAILLE_MO=9999 bash /opt/axion-ia/verifier-...sh        # doit echouer
```

⚠️ La premiere version comparait des HEURES ENTIERES : `SEUIL_AGE_H=0` ne
pouvait donc jamais etre depasse par un age de 0 h, et la branche « trop
vieux » etait **indemontrable** — elle rendait vert. Corrige en comparant des
secondes. Une garde qu'on ne peut pas voir rouge ne garde rien.

#### 🔴 La chaine d'alerte, elle aussi, doit etre EPROUVEE

Le 2026-09-14, run `34817480441` : declenchee avec un seuil impossible, la
surveillance a correctement **rougi**… et **aucun ticket n'a ete ouvert**.
`gh issue create` sortait en `fatal: not a git repository` — ce workflow ne fait
pas de `actions/checkout`, donc `gh` ne savait pas sur quel depot agir.

La garde voyait la panne, personne n'en etait averti. **Une alerte qui ne part
pas vaut exactement une garde absente**, et le job rougissait pour la mauvaise
raison — ce qui aurait envoye chercher du cote du miroir, pas du cote du
messager.

Correctif : `GH_REPO: ${{ github.repository }}` dans l'etape d'alerte.

🔑 Trouve uniquement parce qu'on a declenche la garde **en panne simulee** apres
l'avoir vue verte. Verifier qu'une surveillance detecte ne dit rien sur sa
capacite a PREVENIR : ce sont deux chaines distinctes, et il faut les eprouver
separement.

## Garde-fous disque (2026-11-14)

Suite à l'audit du 14/11/2026 (`_PLAN-DISQUE-VPS-2026-10-23/AUDIT-2026-11-14.md`) : la purge
quotidienne `docker system prune -a --volumes` (workflow `disk-cleanup-prod.yml` et
`scripts/ops/disk-cleanup.sh`) est **supprimée** ; ces scripts la remplacent. Aucun ne fait de
purge Docker : ils mesurent, préviennent, ou archivent avant de ranger `/tmp`.

| Fichier                          | Rôle                                                                                                                                                                                                                        | Cron                                                |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `surveiller-disque.sh`           | Mesure `df /`, historique horaire (`/var/lib/axion-disque/historique.csv`), alerte Telegram 75 % / 85 % / 90 %, top 5 des causes, « plein dans N jours »                                                                    | `*/10 * * * *` (`/etc/cron.d/axion-disque`)         |
| `menage-tmp.sh`                  | Dossiers de `/tmp` > 7 j et > 100 Mo : manifeste de tout le dossier + archive (node_modules compris ; fichiers absents de la branche principale) dans `/root/archives-tmp/`, vérifie (gzip, liste, `tar -d`), puis supprime | `40 4 * * *`                                        |
| `exporter-journal.sh`            | Export compressé des 8 derniers jours du journal (`journalctl --since "-8 days" -o export \| gzip`, vérifié `gzip -t`) → `/root/archives-journal/journal-export-<date>.gz`                                                  | `10 5 * * 0` (dimanche, `/etc/cron.d/axion-disque`) |
| `journald-axion.conf`            | `SystemMaxUse=500M` → `/etc/systemd/journald.conf.d/axion.conf`                                                                                                                                                             | —                                                   |
| `installer-garde-fous-disque.sh` | Installe le tout (idempotent), retire la ligne cassée `disk-alert` du crontab root (sauvegarde d'abord)                                                                                                                     | à lancer à la main, une fois                        |

Installation (sur le VPS, en root, depuis une copie à jour du dépôt) :

```bash
bash scripts/vps/installer-garde-fous-disque.sh --essai   # voir ce qui serait fait
bash scripts/vps/installer-garde-fous-disque.sh
```

Fichier Telegram (secret : jamais dans le dépôt), à créer **une fois, à la main** :

```bash
install -d -m 700 /etc/axion-disque
umask 077
cat > /etc/axion-disque/telegram.env <<'FIN'
TELEGRAM_BOT_TOKEN=<jeton du bot>
TELEGRAM_CHAT_ID=<identifiant du salon « 🔧 Axion-IA — Technique »>
# TELEGRAM_MESSAGE_THREAD_ID=<facultatif : sujet d'un groupe à sujets>
FIN
chmod 600 /etc/axion-disque/telegram.env
/opt/axion-ia/surveiller-disque.sh --essai    # affiche le message sans l'envoyer
```

Les deux scripts ont un mode `--essai`. `menage-tmp.sh` ne touche jamais à `pubB`, `rep-5f*`, `reconc*`,
`iv-out`, `frames`, `alig`, `b-test`, `systemd-private-*`, `snap-private-tmp`, `.X11-unix`, `.ICE-unix`, ni à ce qui commence par `garder-` ; dépôts de référence réglables
(`DEPOTS_REF`, défaut `/opt/studio-axion-ia/source`, ou `/etc/axion-disque/menage-tmp.conf`).
Les copies `.avant-<date>` de l'installeur sont rangées dans `/var/lib/axion-disque/avant/` (jamais à côté du fichier : logrotate et cron lisent leurs dossiers) ; l'export du journal exige 2 Go libres. Le journal `menage-tmp.log` est gardé 2 ans (logrotate `rotate 104`). Avant la limite journald, l'installeur archive le journal (`/root/archives-journal/journal-<date>.tar.gz`, vérifié) et un export hebdomadaire recouvre les 8 derniers jours. `menage-tmp.sh` refuse tout `TMP_DIR` autre que `/tmp` ou `/var/tmp`, met le dossier de côté par renommage atomique avant de le supprimer, et ne réarchive pas un dossier qui a déjà une archive `.partiel` (anomalie à traiter à la main). Un dossier dont l'archive ne se vérifie pas (renommée `.partiel`), ou dont un contrôle d'usage (lsof, docker, find) échoue ou dépasse le délai, est laissé en place. `retirer-anciennes-images-site.sh` (D8, appelé par l'étape « Retirer l'ancienne image du site » de `deploy-coolify.yml`, ou à la main : `--essai <APP_UUID>` n'efface rien, `--appliquer <APP_UUID>` retire) ne retire que les anciennes images du site (`<APP_UUID>:*`, `ghcr.io/will383842/axion-ia:*`) dont la création est antérieure à celle de l'image du conteneur sain, garde l'image servie plus la plus récente des précédentes `<APP_UUID>:*` non servies (retour arrière Coolify, N=1), jamais celle d'un conteneur ni `latest` (le workflow attend jusqu'à 10 min, relevé toutes les 30 s, que plus aucun déploiement Coolify ne soit actif ; le worker n'est lancé qu'après, par le job `deploy_worker` (D8b), donc la boucle passe en général tout de suite ; sinon le retrait est ignoré sans rien retirer ; un retrait par référence dont l'image subsiste est journalisé « étiquette retirée, image gardée » et non compté), abandonne sur une liste noire (studio, sauvegardes, coolify, postgres…), tient un verrou `flock` et journalise dans `/var/log/axion-retrait-images.log` ; **faire un `--essai` sur le serveur avant la première mise en service**. `docker-nettoyage.sh` (cron :15 du
serveur) n'est toujours PAS versionné ici (son contenu n'était pas accessible depuis le dépôt) : à reprendre tel quel depuis le serveur dans une PR dédiée.

## Contrôle quotidien du serveur (lecture seule)

`controle-serveur-site.sh`, joué depuis GitHub par `.github/workflows/controle-serveur-site.yml` (rien n'est copié
sur le serveur). Il signale les programmes, ports ouverts, conteneurs, tâches programmées, clés SSH autorisées et
comptes absents de la liste de référence, plus tout programme de minage, lancé depuis un dossier temporaire ou dont
le fichier a été effacé (ceux-là ne s'attendent jamais, même inscrits à la référence). Seules écritures, dans
`/root/controle-serveur-site/` (700) : le compte rendu du jour (`compte-rendu-JJ.txt`, réécrit le mois suivant).

**Première référence** (à la main, depuis un poste qui a l'accès SSH, à la racine du dépôt ; jamais dans le dépôt) :

```bash
# 1. Relever l'état actuel (à répéter à quelques heures d'écart : les passages se cumulent).
ssh root@<serveur> 'bash -s -- proposer' < scripts/vps/controle-serveur-site.sh
# 2. Relire CHAQUE ligne ; retirer ce qui ne doit pas être là, élucider les lignes « # À EXAMINER ».
ssh -t root@<serveur> 'nano /root/controle-serveur-site/reference.proposee.txt'
# 3. L'adopter.
ssh root@<serveur> 'cd /root/controle-serveur-site && mv reference.proposee.txt reference.txt && chmod 600 reference.txt'
```

« * » est permis dans une ligne (ex. `conteneur|*|ghcr.io/coollabsio/coolify-helper`) ; un motif trop large
(« * », `programme|/*`) est ignoré, et le compte rendu le dit. Puis lancer le workflow à la
main ; le passage quotidien ne s'allume qu'avec la variable de dépôt `CONTROLE_SERVEUR_ACTIF=true`.
