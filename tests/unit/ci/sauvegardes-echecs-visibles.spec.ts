/**
 * Garde : une sauvegarde en échec se voit toujours (console et Telegram), et rien n'annonce une
 * réussite après un échec.
 *
 * Les scripts RÉELS sont exécutés, avec de faux `aws`, `pg_dump`, `curl`, `docker`… en tête du PATH.
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BackupIngestSchema } from "@/server/actions/backups/_zod-schemas";

const RACINE = process.cwd();
const DELAI = 60_000;
let dossier: string;
let faux: string;
let journal: string;
let tmp: string;

function poser(nom: string, corps: string): void {
  writeFileSync(path.join(faux, nom), `#!/usr/bin/env bash\n${corps}\n`);
  chmodSync(path.join(faux, nom), 0o755);
}

beforeEach(() => {
  dossier = mkdtempSync(path.join(tmpdir(), "echecs-visibles-"));
  faux = path.join(dossier, "bin");
  tmp = path.join(dossier, "tmp");
  journal = path.join(dossier, "appels.log");
  mkdirSync(faux);
  mkdirSync(path.join(tmp, "scripts"), { recursive: true });
  writeFileSync(journal, "");

  poser(
    "aws",
    `echo "aws $*" >> "$FAUX_JOURNAL"
if [ -n "\${FAUX_AWS_ECHOUE:-}" ] && [[ "$*" == *$FAUX_AWS_ECHOUE* ]]; then echo refus >&2; exit 1; fi
case "$*" in *" ls "*) echo "2026-12-28 03:00:00 500000 deja-la" ;; esac
exit 0`,
  );
  poser("pg_dump", `[ "\${FAUX_DUMP_ECHOUE:-}" = "1" ] && exit 1; echo dump-de-test`);
  poser(
    "curl",
    `echo "curl $*" >> "$FAUX_JOURNAL"
case "$*" in *api.telegram.org*) [ "\${FAUX_TELEGRAM_ECHOUE:-}" = "1" ] && exit 22 ;; esac
# Jeton passé par l'entrée standard : l'appel doit tout de même se reconnaître dans le journal.
case "$*" in *"--config -"*) sed 's/^/curl-config /' >> "$FAUX_JOURNAL" ;; esac
while [ $# -gt 0 ]; do
  case "$1" in https://raw.githubusercontent.com/*)
    [ "\${FAUX_GITHUB_ECHOUE:-}" = "1" ] && exit 22; source_="$1" ;; esac
  [ "$1" = "-o" ] && cible="$2"
  shift
done
[ -z "\${cible:-}" ] || cp "${RACINE}/scripts/$(basename "$source_")" "$cible"
exit 0`,
  );
  poser("wget", `echo "wget $*" >> "$FAUX_JOURNAL"`);
  poser("apk", `[ "\${FAUX_APK_ECHOUE:-}" = "1" ] && exit 3; exit 0`);
  poser("sleep", "exit 0");
  // \`docker run\` : exécute le script du conteneur, /tmp et /payload étant remplacés.
  poser(
    "docker",
    `case "$1" in
  ps) echo app-test ;;
  inspect) exit 0 ;;
  exec)
    case "$*" in
      *" printenv "*) echo "valeur-$4" ;;
      *pg_dump*) [ "\${FAUX_PLAUSIBLE_PG_ECHOUE:-}" = "1" ] && exit 1; echo PGDMP ;;
      *"SHOW TABLES"*) [ "\${FAUX_CH_ECHOUE:-}" = "1" ] && exit 1; echo events_v2 ;;
      *system.tables*) printf 'events_v2\\tMergeTree\\n' ;;
      *"SHOW CREATE"*) [ "\${FAUX_CH_SCHEMA_ECHOUE:-}" = "1" ] && exit 1; echo "CREATE TABLE x" ;;
      *"SELECT count()"*) echo 12 ;;
      *"SELECT *"*) echo natif ;;
    esac ;;
  run)
    shift
    while [ $# -gt 0 ]; do
      case "$1" in
        -e) export "\${2?}"; shift 2 ;;
        -c) script="$2"; shift 2 ;;
        amazon/aws-cli) shift; exec aws "$@" ;;
        *) shift ;;
      esac
    done
    export FAIL_COUNT_DIR="$FAUX_TMP"; unset FAIL_COUNT_FILE
    exec bash -c "\${script//\\/tmp\\//$FAUX_TMP/}" ;;
esac`,
  );
});
afterEach(() => rmSync(dossier, { recursive: true, force: true }));

function lancer(script: string, args: string[] = [], env: Record<string, string> = {}) {
  writeFileSync(journal, "");
  const r = spawnSync("bash", [path.join(RACINE, script), ...args], {
    encoding: "utf8",
    timeout: 25_000,
    env: {
      PATH: `${faux}:${process.env.PATH ?? ""}`,
      TMPDIR: dossier,
      FAUX_JOURNAL: journal,
      FAUX_TMP: tmp,
      FAIL_COUNT_DIR: tmp,
      // Comme `run-r2-backup.sh` : le chemin reçu doit être suivi, sinon le compteur ne survit pas.
      ...(script.includes("postgres-r2")
        ? { FAIL_COUNT_FILE: path.join(tmp, "backup-fails-r2-count.log") }
        : {}),
      HOSTNAME_TAG: "vps",
      DATABASE_URL: "postgresql://faux/base?schema=public",
      BACKUP_ENCRYPTION_PASSPHRASE: "phrase-de-test",
      R2_ACCESS_KEY_ID: "a",
      R2_SECRET_ACCESS_KEY: "b",
      R2_BUCKET_NAME: "seau",
      R2_BUCKET_IMMUTABLE: "seau-verrouille",
      R2_ENDPOINT: "https://r2.invalid",
      BACKUP_REPORT_URL: "https://site.invalid",
      BACKUP_INGEST_SECRET: "c",
      TELEGRAM_BOT_TOKEN: "jeton",
      TELEGRAM_CHAT_ID: "salon",
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  const appels = readFileSync(journal, "utf8").split("\n").filter(Boolean);
  return {
    code: r.status,
    sortie: `${r.stdout}${r.stderr}`,
    appels,
    telegrams: appels.filter((a) => /text=/.test(a)),
    // Tout compte rendu doit être ACCEPTÉ par la console : un envoi refusé ne laisse aucune trace.
    rendus: appels
      .filter((a) => a.includes("/api/internal/backups"))
      .map((a) => BackupIngestSchema.parse(JSON.parse(/--data (\{.*\})/.exec(a)![1]!))),
  };
}
type Resultat = ReturnType<typeof lancer>;

function echecVisible(r: Resultat, composant: string, raison: RegExp): void {
  expect(r.code, r.sortie).not.toBe(0);
  expect(r.rendus, r.sortie).toHaveLength(1);
  expect(r.rendus[0]).toMatchObject({ component: composant, status: "failed" });
  expect(r.rendus[0]!.failReason).toMatch(raison);
  expect(r.rendus[0]!.consecutiveFailures).toBeGreaterThanOrEqual(1);
  expect(r.telegrams, r.sortie).toHaveLength(1);
  expect(r.telegrams[0]).toContain("🔴");
  expect(r.telegrams[0]).not.toMatch(/\bOK\b|🟢|✅/u);
}

describe("backup-postgres-r2.sh", { timeout: DELAI }, () => {
  const S = "scripts/backup-postgres-r2.sh";

  it.each([
    ["export", { FAUX_DUMP_ECHOUE: "1" }, /export/],
    ["envoi", { FAUX_AWS_ECHOUE: "s3 cp" }, /envoi/],
    ["variable absente", { R2_ENDPOINT: "" }, /R2_ENDPOINT/],
  ])("%s en échec : compte rendu et message dès la première fois", (_n, env, raison) => {
    const r = lancer(S, ["daily"], env as Record<string, string>);
    echecVisible(r, "postgres", raison);
    expect(r.rendus[0]!.kind).toBe("daily");
    // Un « _ » isolé rend le message illisible pour Telegram en Markdown : il ne part pas.
    expect(r.telegrams[0]).not.toContain("parse_mode=Markdown");
  });

  it("second échec de suite : le compte monte et l'alerte le dit", () => {
    lancer(S, ["daily"], { FAUX_DUMP_ECHOUE: "1" });
    const r = lancer(S, ["daily"], { FAUX_DUMP_ECHOUE: "1" });
    expect(r.rendus[0]!.consecutiveFailures).toBe(2);
    expect(r.telegrams[0]).toContain("2 ");
  });

  it("rotation impossible : la copie est faite, la console le dit en avertissement", () => {
    const r = lancer(S, ["daily"], { FAUX_AWS_ECHOUE: "s3 ls" });
    expect(r.code, r.sortie).toBe(0);
    expect(r.rendus).toHaveLength(1);
    expect(r.rendus[0]).toMatchObject({ status: "warning", failReason: "rotation_non_faite" });
    expect(r.appels.filter((a) => a.includes(" s3 cp "))).toHaveLength(2);
    expect(r.telegrams.join()).not.toContain("✅");
  });

  it("essai de restauration en échec : ce n'est pas une sauvegarde ratée", () => {
    const r = lancer(S, ["--restore", "cle"], { FAUX_AWS_ECHOUE: "s3 cp", DIRECT_URL: "x" });
    expect(r.code).not.toBe(0);
    expect(r.rendus).toHaveLength(0);
  });
});

describe("backup-plausible.sh", { timeout: DELAI }, () => {
  const S = "scripts/backup-plausible.sh";

  it("tout va bien : un seul message vert, deux comptes rendus", () => {
    const r = lancer(S);
    expect(r.code, r.sortie).toBe(0);
    expect(r.rendus.map((x) => x.status)).toEqual(["success", "success"]);
    expect(r.telegrams).toHaveLength(1);
    expect(r.telegrams[0]).toContain("Plausible OK");
  });

  it.each([
    ["export de la base", { FAUX_PLAUSIBLE_PG_ECHOUE: "1" }, "plausible_pg"],
    ["envoi de la base", { FAUX_AWS_ECHOUE: "plausible/pg/daily/axion" }, "plausible_pg"],
    ["export des visites", { FAUX_CH_ECHOUE: "1" }, "plausible_clickhouse"],
    ["schéma des visites", { FAUX_CH_SCHEMA_ECHOUE: "1" }, "plausible_clickhouse"],
    ["envoi des visites", { FAUX_AWS_ECHOUE: "plausible/ch/daily/axion" }, "plausible_clickhouse"],
  ])("%s en échec : jamais « OK », et l'autre moitié est faite", (_n, env, composant) => {
    const r = lancer(S, [], env as Record<string, string>);
    expect(r.code, r.sortie).toBe(1);
    expect(r.rendus).toHaveLength(2);
    const [rate, bon] = [true, false].map((x) =>
      r.rendus.find((y) => (y.component === composant) === x),
    );
    expect(rate!.status).toBe("failed");
    expect(rate!.failReason).toBeTruthy();
    expect(bon!.status).toBe("success");
    expect(r.telegrams).toHaveLength(1);
    expect(r.telegrams[0]).toContain("🔴");
    expect(r.telegrams.join()).not.toMatch(/\bOK\b|🟢/u);
    expect(r.sortie).not.toContain("✅ Backup Plausible terminé");
  });

  it("retour à la normale de la base : son compteur repart de zéro", () => {
    lancer(S, [], { FAUX_PLAUSIBLE_PG_ECHOUE: "1" });
    const temoin = path.join(tmp, "backup-fails-plausible_pg-count.log");
    expect(existsSync(temoin)).toBe(true);
    lancer(S);
    expect(existsSync(temoin)).toBe(false);
  });
});

describe("scripts/vps : arrêt inattendu", { timeout: DELAI }, () => {
  const HORAIRE = "scripts/vps/run-pg-hourly-backup.sh";

  it.each([
    [HORAIRE, "postgres"],
    ["scripts/vps/run-files-backup.sh", "files_utilisateurs"],
    ["scripts/vps/run-docuseal-backup.sh", "docuseal"],
  ])("%s : envoi refusé", (script, composant) => {
    poser("tar", "echo archive");
    echecVisible(
      lancer(script, script === HORAIRE ? [] : ["daily"], { FAUX_AWS_ECHOUE: "s3 cp" }),
      composant,
      /envoi/,
    );
  });

  it("miroir des pièces légales : copie refusée", () => {
    poser(
      "aws",
      `case "$*" in *--dryrun*) echo "(dryrun) copy: s3://valeur-R2_BUCKET_NAME/documents/a.pdf to x" ;;
  *head-object*) echo "404" >&2; exit 254 ;; *" s3 cp "*) exit 1 ;; esac`,
    );
    echecVisible(lancer("scripts/vps/run-documents-mirror.sh"), "files_documents", /s3_cp_failed/);
  });

  it("DocuSeal : archive incomplète, jamais annoncée réussie ; un raté passager est repris", () => {
    const S = "scripts/vps/run-docuseal-backup.sh";
    poser("tar", `echo coupe; echo "tar: ./x: I/O error" >&2; exit 1`);
    const r = lancer(S, ["daily"]);
    echecVisible(r, "docuseal", /archive/);
    expect(r.appels.join("\n")).not.toContain(" s3 cp ");

    rmSync(path.join(tmp, "backup-fails-docuseal-count.log"), { force: true });
    poser(
      "tar",
      `echo tar >> "$FAUX_JOURNAL"; [ "$(grep -c '^tar$' "$FAUX_JOURNAL")" -gt 1 ] || exit 1; echo archive`,
    );
    const repris = lancer(S, ["daily"]);
    expect(repris.code, repris.sortie).toBe(0);
    expect(repris.rendus.map((x) => x.status)).toEqual(["success"]);
  });

  it("copie horaire : l'échec atteint la console, une réussite ordinaire n'y écrit rien", () => {
    // La console ne connaît pas le type « horaire », et une réussite horaire cacherait une copie
    // quotidienne arrêtée : seuls l'échec et le retour à la normale sont envoyés.
    expect(lancer(HORAIRE).rendus).toHaveLength(0);
    const ko = lancer(HORAIRE, [], { FAUX_DUMP_ECHOUE: "1" });
    echecVisible(ko, "postgres", /horaire/);
    const retour = lancer(HORAIRE);
    expect(retour.rendus.map((x) => x.status)).toEqual(["success"]);
    expect(lancer(HORAIRE).rendus).toHaveLength(0);
  });

  it("copie horaire rétablie : n'efface pas l'échec de la copie quotidienne", () => {
    lancer(HORAIRE, [], { FAUX_DUMP_ECHOUE: "1" });
    writeFileSync(path.join(tmp, "backup-fails-r2-count.log"), "1\n");
    expect(lancer(HORAIRE).rendus).toHaveLength(0);
  });

  it.each([
    "run-r2-backup.sh",
    "run-pg-hourly-backup.sh",
    "run-files-backup.sh",
    "run-docuseal-backup.sh",
    "run-plausible-backup.sh",
    "run-documents-mirror.sh",
    "run-backup-digest.sh",
  ])("%s : conteneur mal préparé, un message part quand même", (nom) => {
    const r = lancer(`scripts/vps/${nom}`, [], { FAUX_APK_ECHOUE: "1" });
    expect(r.code).not.toBe(0);
    expect(r.telegrams, r.sortie).toHaveLength(1);
    expect(r.telegrams[0]).toMatch(/^wget .*🔴/u);
  });

  it("run-secrets-backup.sh : mêmes protections", () => {
    // Son corps est monté dans le conteneur par un fichier : vérifié sur le texte.
    const t = readFileSync(path.join(RACINE, "scripts/vps/run-secrets-backup.sh"), "utf8");
    const ordre = ["trap demarrage_rate EXIT", "apk add", "source /tmp/backup-lib.sh"].map((x) =>
      t.indexOf(x),
    );
    expect(ordre[0]).toBeGreaterThan(0);
    expect(ordre).toEqual([...ordre].sort((a, b) => a - b));
    expect(t.indexOf("trap signaler_sortie EXIT")).toBeGreaterThan(ordre[2]!);
  });

  it("Plausible depuis le serveur : l'échec prévient, la réussite reste silencieuse", () => {
    const S = "scripts/vps/run-plausible-backup.sh";
    const bon = lancer(S, ["daily"]);
    expect(bon.code, bon.sortie).toBe(0);
    expect(bon.telegrams).toHaveLength(0);
    const ko = lancer(S, ["daily"], { FAUX_CH_ECHOUE: "1" });
    expect(ko.code).not.toBe(0);
    expect(ko.telegrams).toHaveLength(1);
    expect(ko.telegrams[0]).toContain("🔴");
  });

  it("bilan quotidien : un envoi raté n'est pas annoncé « envoyé »", () => {
    const S = "scripts/vps/run-backup-digest.sh";
    expect(lancer(S).sortie).toContain("digest envoyé");
    const r = lancer(S, [], { FAUX_TELEGRAM_ECHOUE: "1" });
    expect(r.code).not.toBe(0);
    expect(r.sortie).not.toContain("digest envoyé");
  });
});

describe("miroir hors serveur", { timeout: DELAI }, () => {
  const MIROIR = "scripts/vps/run-storagebox-mirror.sh";
  const secret = () => {
    const f = path.join(dossier, "secret");
    writeFileSync(f, "x");
    poser("sshpass", `cat > /dev/null; echo "-rw-r--r-- 1 u g 99999999 Dec 28 03:00 gros"`);
    return { SB_SECRET: f };
  };

  it("liste illisible : compté comme un échec, et un message part", () => {
    const r = lancer(MIROIR, [], { ...secret(), FAUX_AWS_ECHOUE: "s3 ls" });
    expect(r.code, r.sortie).toBe(1);
    expect(r.sortie).toMatch(/Bilan : 0 copie\(s\), [1-9]\d* échec\(s\)/);
    expect(r.telegrams).toHaveLength(1);
    // Le jeton ne passe pas en argument, visible de tous les processus du serveur.
    expect(r.telegrams[0]).not.toContain("valeur-TELEGRAM_BOT_TOKEN");
    expect(r.appels.join("\n")).toMatch(/curl-config .*api\.telegram\.org/);
  });

  it("mot de passe absent : un message part", () => {
    const r = lancer(MIROIR, [], { SB_SECRET: path.join(dossier, "rien") });
    expect(r.code).toBe(1);
    expect(r.telegrams).toHaveLength(1);
  });

  it.each([
    ["Bilan : 5 copie(s), 0 échec(s)", 0],
    ["Bilan : 4 copie(s), 1 échec(s)", 1],
    ["❌ sshpass manquant", 1],
    ["Bilan : 0 copie(s), 10 échec(s)", 1],
  ])("le contrôle lit le dernier passage : « %s »", (derniere, code) => {
    const f = path.join(dossier, "miroir.log");
    writeFileSync(f, `Bilan : 2 copie(s), ${code ? 0 : 3} échec(s)\n\n${derniere}\n`);
    const r = lancer("scripts/vps/verifier-miroir-storagebox.sh", [], { ...secret(), JOURNAL: f });
    expect(r.code, r.sortie).toBe(code);
  });
});
