# R22 — Backup Postgres restore drill (trimestriel)

- **Code** : R22
- **Version** : 1.0
- **Date dernière maj** : 2026-05-15
- **Sévérité** : 🟢 **P2 — routine** (drill préventif) · 🔴 **P0** si vrai incident
- **Impact si non traité** : RTO/RPO inconnus → en cas de vraie corruption, downtime imprévisible. Doctrine §15 doc 09 exige test mensuel/trimestriel.

## Trigger

- **Drill préventif** : tous les 3 mois (1er du trimestre, fenêtre off-hours dimanche 03:00 UTC).
- **Incident réel** : R03 / R06 déclenche → bascule sur ce runbook §4.
- Sentry alerte "data inconsistency" + Will valide restore.

## Cible mesurée

- **RTO** (Recovery Time Objective) : ≤ 30 min cible V1 / ≤ 15 min cible V2.
- **RPO** (Recovery Point Objective) : ≤ 24h (backup quotidien) cible V1 / ≤ 1h V2 (WAL streaming).

## Prérequis

- SSH `root@178.105.55.15` + Hetzner Storage Box credentials (`.secrets/api-tokens.env`).
- Script `axionia/scripts/backup-postgres.sh` (mémoire `runbook-deploy.md` §9).
- Window ops 30 min minimum.

## Étapes drill préventif (quarterly)

### 1. Annoncer maintenance (1h avant)

```bash
curl -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
  -d "chat_id=${TELEGRAM_CHAT_ID}" \
  -d "text=🟡 [MAINTENANCE] Drill restore PG planifié dans 1h ($(date +%H:%M))"
```

### 2. Snapshot Hetzner pré-drill (rollback safety net)

Voir `coolify-procedures.md` §7. Snapshot complet VM avant manipulation DB.

### 3. Créer DB de test isolée

```bash
ssh root@178.105.55.15
docker exec axion-ia-postgres-prod psql -U axion_ia -d postgres -c "CREATE DATABASE axion_ia_drill_$(date +%Y%m) TEMPLATE template0;"
```

### 4. Lister backups disponibles

```bash
ssh "${HETZNER_STORAGE_USER}@${HETZNER_STORAGE_HOST}" "ls -lh /backups/postgres/daily/ | tail -10"
```

Choisir backup `< 24h` :

```
axion-ia-pg-daily-20260514-030000-<hôte>.sql.gz.enc
```

### 5. Mesurer début restore

```bash
START_TS=$(date +%s)
echo "Drill start: $(date)"
```

### 6. Restore vers DB drill

La base restaurée est celle de `DATABASE_URL`, et elle seule (le script n'a pas d'option `--target-db`
et refuse tout argument en trop). Avant de lancer, mettre dans `DRILL_DATABASE_URL` l'adresse de la base
`axion_ia_drill_YYYYMM`, **jamais celle de la production**. La base doit être vide, et le client `psql`
de même version majeure que le serveur (`psql --version`). La restauration s'arrête à la première erreur
et n'écrit alors rien :

```bash
DATABASE_URL="${DRILL_DATABASE_URL:?adresse de la base drill}" \
  bash /var/www/axion-ia/axionia/scripts/backup-postgres.sh \
  --restore axion-ia-pg-daily-<AAAAMMJJ>-<HHMMSS>-<hôte>.sql.gz.enc
```

### 7. Re-apply FTS migrations (raw SQL hors Prisma)

```bash
docker exec -i axion-ia-postgres-prod psql -U axion_ia -d axion_ia_drill_$(date +%Y%m) \
  < /var/www/axion-ia/axionia/prisma/migrations_fts/0002_fts_setup.sql
```

### 8. Mesurer fin restore + RTO

```bash
END_TS=$(date +%s)
RTO_MIN=$(( (END_TS - START_TS) / 60 ))
echo "Drill end: $(date) - RTO measured: ${RTO_MIN} min"
```

Critère succès :

- RTO ≤ 30 min ✅
- 30 < RTO ≤ 60 min ⚠️ (action prévue : optimiser script)
- RTO > 60 min ❌ (ADR scaling backup strategy)

### 9. Vérifier intégrité DB drill

```bash
docker exec axion-ia-postgres-prod psql -U axion_ia -d axion_ia_drill_$(date +%Y%m) -c "
  SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public') AS tables,
    (SELECT COUNT(*) FROM articles) AS articles,
    (SELECT COUNT(*) FROM knowledge_entries) AS kb_entries,
    (SELECT COUNT(*) FROM submissions) AS demandes,
    (SELECT MAX(created_at) FROM articles) AS last_article;
"
```

Comparer avec DB prod live :

```bash
docker exec axion-ia-postgres-prod psql -U axion_ia -d axion_ia_prod -c "
  SELECT COUNT(*) FROM articles;
"
```

Différence attendue : < 1 jour de data (RPO).

### 10. Cleanup DB drill

```bash
docker exec axion-ia-postgres-prod psql -U axion_ia -d postgres -c "DROP DATABASE axion_ia_drill_$(date +%Y%m);"
```

### 11. Documenter résultats

Ajouter ligne dans `_AUDIT/PG-RESTORE-DRILL-LOG.md` :

```markdown
| Date       | RTO    | RPO measured | Backup used      | Result | Notes |
| ---------- | ------ | ------------ | ---------------- | ------ | ----- |
| 2026-05-15 | 18 min | 6h           | daily-2026-05-14 | ✅     | OK    |
```

### 12. Notifier fin

```bash
curl -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
  -d "chat_id=${TELEGRAM_CHAT_ID}" \
  -d "text=🟢 [MAINTENANCE] Drill OK — RTO ${RTO_MIN} min, intégrité validée"
```

## Étapes restore réel (incident)

Suivre la suite complète et copiable de `docs/ops/runbook-incident.md` §4.2, dans cet ordre :

1. Vérifier que le client `psql` a la même version majeure que le serveur.
2. Préparer le conteneur de rejeu, puis arrêter le site et le worker **dans Coolify** ; contrôler avec `docker ps`.
3. Créer une base **neuve et vide**.
4. Restaurer avec `DATABASE_URL=<adresse de la base neuve>` placé devant la commande.
5. Re-apply FTS migrations, puis vérifier (nombre de tables, quelques comptages).
6. Basculer par renommage, en **gardant** l'ancienne base.
7. **OBLIGATOIRE** : rejouer les demandes d'effacement et les oppositions aux e-mails reçues après la date de
   la copie (`docs/runbooks/R33-disaster-recovery-cold-start.md`, étapes 3 bis et 3 ter). Les journaux se
   lisent dans l'ancienne base gardée (`$BASE_GARDEE`). **Ne pas redémarrer le worker avant** : des e-mails
   pourraient partir à des personnes qui s'y sont opposées.
8. Relancer le site et le worker dans Coolify, contrôler avec `docker ps`, vérifier `curl /api/healthz`.

## Vérifications post-drill

- [ ] RTO mesuré ≤ cible (30 min V1).
- [ ] Intégrité DB drill : counts cohérents.
- [ ] DB drill droppée (pas de pollution).
- [ ] Log drill ajouté à `_AUDIT/PG-RESTORE-DRILL-LOG.md`.
- [ ] Si RTO > cible : ADR créé pour amélioration script.

## Rollback

- Drill sur DB isolée → pas de rollback nécessaire.
- Restore réel → rollback = redonner son nom à l'ancienne base gardée (§4.2).

## Escalation

| Niveau | Contact         | Quand                                       |
| ------ | --------------- | ------------------------------------------- |
| L1     | Will            | toujours pour drill (validation + créneaux) |
| L2     | Hetzner support | si Storage Box inaccessible                 |
| L3     | DPO             | si restore réel touche données users        |

## Liens

- Legacy `docs/ops/runbook-incident.md` §4.2 (restore opérationnel)
- Legacy `docs/ops/runbook-deploy.md` §9 (backup config)
- Code : `axionia/scripts/backup-postgres.sh`
- Mémoire `axionia_session_2026-05-09_stabilisation_complete` — snapshot Hetzner discipline
- ADR 0009 — hosting + backup strategy

## Version du client PostgreSQL des essais

Le client de l'essai est de la même version majeure que le serveur (16, `scripts/lib-client-postgres.sh`) :
l'essai l'affiche et s'arrête sinon.

Ces essais tournent sur `ubuntu-24.04` parce qu'elle fournit le client 16 (rien n'est téléchargé) ; le jour
où GitHub retire cette image, le garde-fou de version échoue et il faudra ajouter le dépôt officiel
PostgreSQL signé ou lancer le client depuis l'image `postgres:16-alpine`.

## Phrase de sauvegarde précédente (après rotation)

Les archives chiffrées avant une rotation restent chiffrées avec l'ancienne phrase. Tout ce qui les
restaure essaie `BACKUP_ENCRYPTION_PASSPHRASE`, puis `BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE` si elle
est définie, et le journal dit « phrase courante » ou « phrase précédente »
(`scripts/lib-dechiffrer-sauvegarde.sh`). Le chiffrement n'utilise que la courante.

- Workflows : poser le secret GitHub `BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE`.
- Restauration à la main (`--restore`, `RESTORE_KEY`) : exporter la même variable.
- Prouver qu'une archive ancienne se restaure : lancer `restore-drill-monthly` avec **un seul** test et
  l'entrée `archive` (clé R2, ex. `postgres/monthly/<nom>.enc`). Ce résultat n'est pas envoyé à la console.
