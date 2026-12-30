/**
 * `scripts/backup-postgres.sh` (Storage Box) : `--restore` était pris pour un type de sauvegarde et
 * sortait en « Type inconnu » avant le bloc de restauration. On joue le vrai script avec de fausses
 * commandes (`pg_dump`, `rsync`, `ssh`, `psql`, `curl`) : rien ne sort de la machine.
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = path.join(process.cwd(), "scripts/backup-postgres.sh");
const PHRASE = "phrase-essai-A";
const SQL = "SELECT 'donnee-essai';\n";
const DELAI = 60_000;

const FAUX = {
  pg_dump: `echo pg_dump >>"$FAUX/appels"; printf '%s' "$SQL_ESSAI"`,
  psql: `printf 'psql %s\\n' "$*" >>"$FAUX/appels"; cat >"$FAUX/psql.sql"
stat -c%a "$BACKUP_DIR/restore.sql" >"$FAUX/droits"; exit "\${PSQL_CODE:-0}"`,
  // Le « distant » est un dossier local : « user@hote:/chemin » devient « $FAUX/distant/chemin ».
  rsync: `printf 'rsync %s\\n' "$*" >>"$FAUX/appels"
src="\${@: -2:1}"; dst="\${@: -1}"
case "$src" in *@*:*) src="$FAUX/distant\${src#*:}" ;; esac
case "$dst" in *@*:*) dst="$FAUX/distant\${dst#*:}"; mkdir -p "$(dirname "$dst")" ;; esac
cp "$src" "$dst"`,
  ssh: `printf 'ssh %s\\n' "$2" >>"$FAUX/appels"
case "$2" in "stat -c%s "*) stat -c%s "$FAUX/distant\${2#stat -c%s }" ;; esac`,
  curl: `printf '%s\\n' "$*" >>"$FAUX/telegram"`,
};

let bac: string;

beforeEach(() => {
  bac = mkdtempSync(path.join(tmpdir(), "storagebox-"));
  mkdirSync(path.join(bac, "bin"));
  for (const [nom, corps] of Object.entries(FAUX)) {
    writeFileSync(path.join(bac, "bin", nom), `#!/usr/bin/env bash\n${corps}\n`);
    chmodSync(path.join(bac, "bin", nom), 0o755);
  }
});
afterEach(() => rmSync(bac, { recursive: true, force: true }));

function lancer(args: string[], plus: Record<string, string> = {}) {
  rmSync(path.join(bac, "appels"), { force: true });
  const r = spawnSync("bash", [SCRIPT, ...args], {
    env: {
      PATH: `${path.join(bac, "bin")}:${process.env.PATH}`,
      FAUX: bac,
      SQL_ESSAI: SQL,
      BACKUP_DIR: path.join(bac, "local"),
      BACKUP_ENCRYPTION_PASSPHRASE: PHRASE,
      DATABASE_URL: "postgresql://x@localhost/essai",
      HETZNER_STORAGE_USER: "u",
      HETZNER_STORAGE_HOST: "hote.invalid",
      ...plus,
    } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8",
  });
  const tout = `${r.stdout}${r.stderr}`;
  expect(tout).not.toContain("phrase-essai");
  const f = path.join(bac, "appels");
  return { code: r.status, tout, appels: existsSync(f) ? readFileSync(f, "utf8") : "" };
}

/** Une archive chiffrée comme la sauvegarde, posée sur le faux « distant ». */
function archiveDistante(type: string, phrase = PHRASE): string {
  const nom = `axion-ia-pg-${type}-20260101-000000-essai.sql.gz.enc`;
  const dossier = path.join(bac, "distant/backups/postgres", type);
  mkdirSync(dossier, { recursive: true });
  const r = spawnSync(
    "bash",
    [
      "-c",
      `gzip | openssl enc -aes-256-cbc -salt -pbkdf2 -iter 100000 -pass env:P -out "$0"`,
      path.join(dossier, nom),
    ],
    { input: SQL, env: { PATH: process.env.PATH, P: phrase } as unknown as NodeJS.ProcessEnv },
  );
  expect(r.status).toBe(0);
  return nom;
}

describe("backup-postgres.sh", { timeout: DELAI }, () => {
  it.each(["daily", "weekly", "monthly"])(
    "--restore (%s) : télécharge du bon dossier, déchiffre et restaure",
    (type) => {
      const nom = archiveDistante(type);
      const r = lancer(["--restore", nom]);
      expect(r.tout).not.toContain("Type inconnu");
      expect(r.code).toBe(0);
      expect(r.appels).toContain(`:/backups/postgres/${type}/${nom} `);
      expect(r.appels).toContain(
        "psql -X -v ON_ERROR_STOP=1 --single-transaction postgresql://x@localhost/essai\n",
      );
      expect(readFileSync(path.join(bac, "droits"), "utf8").trim()).toBe("600");
      expect(r.appels).not.toContain("pg_dump");
      expect(readFileSync(path.join(bac, "psql.sql"), "utf8")).toBe(SQL);
      expect(existsSync(path.join(bac, "local/restore.sql"))).toBe(false);
    },
  );

  it("--restore : psql en échec, le script échoue et la copie en clair est effacée", () => {
    const r = lancer(["--restore", archiveDistante("daily")], {
      PSQL_CODE: "3",
      TELEGRAM_BOT_TOKEN: "jeton-essai",
      TELEGRAM_CHAT_ID: "salon-essai",
    });
    expect(r.code).not.toBe(0);
    expect(r.tout).not.toContain("Restore terminé");
    expect(r.tout).toContain("Restauration en échec");
    // Telegram reçoit l'échec, et aucun message de réussite.
    const telegram = readFileSync(path.join(bac, "telegram"), "utf8");
    expect(telegram).toContain("Restore KO");
    expect(telegram).not.toContain("Restore terminé");
    expect(telegram).not.toContain("🟢");
    expect(existsSync(path.join(bac, "local/restore.sql"))).toBe(false);
  });

  it("--restore : `?schema=public` (réglage Prisma) n'arrive pas à psql", () => {
    const r = lancer(["--restore", archiveDistante("daily")], {
      DATABASE_URL: "postgresql://x@localhost/essai?schema=public",
    });
    expect(r.code).toBe(0);
    expect(r.appels).toContain("--single-transaction postgresql://x@localhost/essai\n");
    expect(r.appels).not.toContain("schema=");
  });

  it.each([
    "../axion-ia-pg-daily-20260101-000000-essai.sql.gz.enc",
    "axion-ia-pg-daily-20260101-000000-../essai.sql.gz.enc",
    "axion-ia-pg-daily-20260101-000000-essai;id.sql.gz.enc",
    "autre-pg-daily-20260101-000000-essai.sql.gz.enc",
    "axion-ia-pg-horaire-20260101-000000-essai.sql.gz.enc",
  ])("--restore %j : nom refusé sans aucun appel", (nom) => {
    const r = lancer(["--restore", nom]);
    expect(r.code).toBe(1);
    expect(r.tout).toContain("Nom de sauvegarde refusé");
    expect(r.appels).toBe("");
  });

  it("--restore : une archive à la phrase précédente se restaure", () => {
    const nom = archiveDistante("monthly", "phrase-essai-ancienne");
    const r = lancer(["--restore", nom], {
      BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: "phrase-essai-ancienne",
    });
    expect(r.code).toBe(0);
    expect(r.tout).toContain("phrase précédente");
    expect(readFileSync(path.join(bac, "psql.sql"), "utf8")).toBe(SQL);
  });

  it("--restore : un argument en trop (ancien --target-db du runbook) est refusé sans rien écrire", () => {
    const r = lancer(["--restore", archiveDistante("daily"), "--target-db", "essai"]);
    expect(r.code).toBe(1);
    expect(r.tout).toContain("Argument en trop");
    expect(r.appels).toBe("");
  });

  it("--restore sans nom de fichier : refusé", () => {
    const r = lancer(["--restore"]);
    expect(r.code).not.toBe(0);
    expect(r.appels).toBe("");
  });

  it.each([[["inconnu"]], [["--type", "horaire"]], [["--restaure", "x"]]])(
    "type inconnu %j : toujours refusé",
    (args) => {
      const r = lancer(args);
      expect(r.code).toBe(1);
      expect(r.tout).toContain("Type inconnu");
      expect(r.appels).toBe("");
    },
  );

  it.each([
    [[], "daily", 8],
    [["--type", "weekly"], "weekly", 5],
    [["--type", "monthly"], "monthly", 13],
  ] as const)("sauvegarde %j : %s, comme avant", (args, type, rang) => {
    const r = lancer([...args]);
    expect(r.code).toBe(0);
    expect(r.appels).toContain("pg_dump");
    expect(r.appels).toContain(`hote.invalid:/backups/postgres/${type}/axion-ia-pg-${type}-`);
    expect(r.appels).toContain(`tail -n +${rang} `);
    expect(r.appels).not.toContain("psql");
    // Le fichier réellement envoyé se déchiffre et redonne le SQL d'origine.
    const envoyes = readdirSync(path.join(bac, "distant/backups/postgres", type));
    expect(envoyes).toHaveLength(1);
    const clair = spawnSync(
      "bash",
      [
        "-c",
        `set -o pipefail; openssl enc -aes-256-cbc -d -pbkdf2 -iter 100000 -pass env:P -in "$0" | gunzip`,
        path.join(bac, "distant/backups/postgres", type, envoyes[0]!),
      ],
      {
        env: { PATH: process.env.PATH, P: PHRASE } as unknown as NodeJS.ProcessEnv,
        encoding: "utf8",
      },
    );
    expect(clair.status).toBe(0);
    expect(clair.stdout).toBe(SQL);
  });
});
