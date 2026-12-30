#!/usr/bin/env bash
# Backup fichiers utilisateurs (CV + console-docs + reviews-media + image-bank
# + images de la console éditoriale + PDF des guides) chiffré -> R2. ADR 0032.
# Les stockages /var/data/editorial-media et /var/data/guides-reseau sont retrouvés par
# `docker inspect` du conteneur de l'app (volume nommé ou dossier de l'hôte) et montés :ro ;
# un chemin non monté est sauté avec un message, sans échec.
# tar crash-consistent des volumes montés :ro. Copie OFF-SITE (complète le snapshot Hetzner).
# Modèle : run-docuseal-backup.sh. Ajouté 2026-07-11.
set -e
TYPE="${1:-daily}"
APP_CT=$(docker ps --filter "name=mqbmlz1bcwsdwi3t9fxsllqt" --format '{{.Names}}' | head -1)
# Stockages montés dans l'app : chemin du conteneur -> /data/<nom> dans le conteneur de sauvegarde.
EXTRA_MOUNTS=()
MOUNTS_INFO=$(docker inspect -f '{{range .Mounts}}{{.Type}}|{{.Name}}|{{.Source}}|{{.Destination}}{{"\n"}}{{end}}' "$APP_CT" 2>/dev/null || true)
for PAIR in /var/data/editorial-media:editorial-media /var/data/guides-reseau:guides-reseau; do
  DEST_PATH="${PAIR%%:*}"; DEST_NAME="${PAIR##*:}"
  LINE=$(printf '%s\n' "$MOUNTS_INFO" | awk -F'|' -v d="$DEST_PATH" '$4 == d {print; exit}')
  if [ -z "$LINE" ]; then
    echo "⚠️  $DEST_PATH n'est pas monté dans $APP_CT : sauté (rien à sauvegarder pour $DEST_NAME)."
    continue
  fi
  M_TYPE=$(echo "$LINE" | cut -d'|' -f1); M_NAME=$(echo "$LINE" | cut -d'|' -f2); M_SRC=$(echo "$LINE" | cut -d'|' -f3)
  if [ "$M_TYPE" = "volume" ] && [ -n "$M_NAME" ]; then SRC="$M_NAME"; else SRC="$M_SRC"; fi
  echo "✔ $DEST_PATH ($M_TYPE) -> $SRC : inclus (lecture seule)"
  EXTRA_MOUNTS+=(-v "$SRC:/data/$DEST_NAME:ro")
done
docker run --rm \
  -v /var/lib/axion-backup:/state \
  -e FAIL_COUNT_DIR=/state \
  --network=coolify \
  -e BACKUP_TYPE="$TYPE" \
  -e BACKUP_ENCRYPTION_PASSPHRASE="$(docker exec $APP_CT printenv BACKUP_ENCRYPTION_PASSPHRASE)" \
  -e R2_ACCOUNT_ID="$(docker exec $APP_CT printenv R2_ACCOUNT_ID)" \
  -e R2_ACCESS_KEY_ID="$(docker exec $APP_CT printenv R2_ACCESS_KEY_ID)" \
  -e R2_SECRET_ACCESS_KEY="$(docker exec $APP_CT printenv R2_SECRET_ACCESS_KEY)" \
  -e R2_BUCKET_NAME="$(docker exec $APP_CT printenv R2_BUCKET_NAME)" \
  -e R2_ENDPOINT="$(docker exec $APP_CT printenv R2_ENDPOINT)" \
  -e BACKUP_REPORT_URL="https://axion-ia.com" \
  -e BACKUP_INGEST_SECRET="$(docker exec $APP_CT printenv BACKUP_INGEST_SECRET)" \
  -e TELEGRAM_BOT_TOKEN="$(docker exec $APP_CT printenv TELEGRAM_BOT_TOKEN)" \
  -e TELEGRAM_CHAT_ID="$(docker exec $APP_CT printenv TELEGRAM_CHAT_ID)" \
  -v mqbmlz1bcwsdwi3t9fxsllqt-cv-storage:/data/cv:ro \
  -v mqbmlz1bcwsdwi3t9fxsllqt-console-docs:/data/console-docs:ro \
  -v /var/data/reviews-media:/data/reviews-media:ro \
  -v mqbmlz1bcwsdwi3t9fxsllqt-image-bank:/data/image-bank:ro \
  "${EXTRA_MOUNTS[@]}" \
  postgres:16-alpine \
  bash -c '
    set -eo pipefail
    # Avant la bibliothèque, rien ne sait prévenir : une préparation ratée le dit elle-même.
    demarrage_rate() {
      code=$?
      [ "$code" -eq 0 ] || wget -q -T 10 -O /dev/null --post-data "chat_id=${TELEGRAM_CHAT_ID:-}&text=🔴 Sauvegarde des fichiers : préparation en échec (code ${code}), rien n a été fait" "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN:-}/sendMessage" || true
    }
    trap demarrage_rate EXIT
    apk add --no-cache aws-cli openssl curl bash >/dev/null
    mkdir -p /tmp/scripts
    curl -fsS https://raw.githubusercontent.com/will383842/axion-ia/main/scripts/backup-lib.sh -o /tmp/scripts/backup-lib.sh
    export COMPONENT=files_utilisateurs COMPONENT_LABEL=FILES HOSTNAME_TAG=vps
    export DATE_TAG=$(date -u +%Y%m%d-%H%M%S)
    source /tmp/scripts/backup-lib.sh
    trap signaler_sortie EXIT
    require_var BACKUP_ENCRYPTION_PASSPHRASE; require_var R2_ENDPOINT; require_var R2_BUCKET_NAME
    START=$(date +%s)
    NAME="axion-ia-files-${BACKUP_TYPE}-${DATE_TAG}-vps.tar.gz.enc"
    # tar rend 1 dès qu un fichier disparaît pendant la lecture (volumes en service) : l archive est
    # alors complète pour tout le reste, on la garde, sauf au-delà de DISPARUS_MAX fichiers.
    # Un fichier raccourci pendant la lecture arrête tar (« short read ») : un second essai, un seul.
    # Toute autre erreur = échec, rien n est envoyé.
    # Le journal ne dit que des nombres, jamais de nom de fichier.
    DISPARUS_MAX=20
    archiver() {
      set +e
      tar -C /data --exclude=./image-bank/.import-tmp -cf - . 2>/tmp/tar.err | gzip -9 | encrypt_aes > /tmp/${NAME}
      CODES=("${PIPESTATUS[@]}")
      set -e
    }
    archiver
    if [ "${CODES[0]}" -ne 0 ] && grep -q "^tar: short read$" /tmp/tar.err; then
      echo "⚠️  Un fichier a été raccourci pendant l archivage : second essai."
      archiver
    fi
    DISPARUS=$(grep -c ": No such file or directory$" /tmp/tar.err || true)
    AUTRES=$(grep -vc -e ": No such file or directory$" -e "error exit delayed from previous errors$" /tmp/tar.err || true)
    ARCHIVE_OK=1
    if [ "${CODES[1]}" -ne 0 ] || [ "${CODES[2]}" -ne 0 ]; then ARCHIVE_OK=0; fi
    if [ "${CODES[0]}" -ne 0 ]; then
      if [ "$DISPARUS" -gt 0 ] && [ "$DISPARUS" -le "$DISPARUS_MAX" ] && [ "$AUTRES" -eq 0 ] && grep -q "error exit delayed" /tmp/tar.err; then
        echo "⚠️  $DISPARUS fichier(s) disparu(s) pendant l archivage : le reste est sauvegardé."
      else
        ARCHIVE_OK=0
      fi
    fi
    if [ "$ARCHIVE_OK" -ne 1 ]; then
      echo "❌ Archivage en échec (codes ${CODES[*]}, $DISPARUS fichier(s) disparu(s), maximum $DISPARUS_MAX, $AUTRES autre(s) erreur(s)) : rien n est envoyé."
      record_fail "files_archive"
      report_backup_run "failed" "null" "$(( $(date +%s) - START ))" "r2" "" "files_archive"
      exit 1
    fi
    SIZE=$(stat -c%s /tmp/${NAME}); KEY="files/${BACKUP_TYPE}/${NAME}"
    ETAPE=envoi
    upload_r2 /tmp/${NAME} "$R2_BUCKET_NAME" "$KEY"
    prune_r2 "$R2_BUCKET_NAME" "files/${BACKUP_TYPE}/" 14
    DUR=$(( $(date +%s) - START )); record_success
    report_backup_run "success" "$SIZE" "$DUR" "r2" "$KEY"
    #DIGEST-SILENCED notify_telegram "OK ${BACKUP_TYPE} · $(du -h /tmp/${NAME}|cut -f1) · ${DUR}s" "🟢"
    echo "✅ Files backup OK : $KEY ($(du -h /tmp/${NAME}|cut -f1))"
  '
