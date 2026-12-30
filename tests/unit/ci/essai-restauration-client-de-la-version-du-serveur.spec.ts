/**
 * Garde : l'essai de restauration se joue avec un client PostgreSQL de la version du serveur.
 *
 * Les scripts RÉELS sont exécutés avec de fausses commandes `aws`, `openssl`, `pg_restore`, `psql`,
 * `sudo` en tête du PATH. Les workflows sont lus comme du texte.
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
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

const RACINE = process.cwd();
const lire = (f: string) => readFileSync(path.join(RACINE, f), "utf8");
const MAJEURE = /^PG_MAJEURE=(\d+)$/m.exec(lire("scripts/lib-client-postgres.sh"))?.[1];

let bac: string;
const poser = (chemin: string, corps: string) => {
  writeFileSync(chemin, `#!/usr/bin/env bash\n${corps}\n`);
  chmodSync(chemin, 0o755);
};

beforeEach(() => {
  bac = mkdtempSync(path.join(tmpdir(), "client-pg-"));
  mkdirSync(path.join(bac, "bin"));
});
afterEach(() => rmSync(bac, { recursive: true, force: true }));

function lancer(script: string, env: Record<string, string>) {
  const r = spawnSync("bash", [path.join(RACINE, script)], {
    encoding: "utf8",
    timeout: 25_000,
    env: {
      PATH: `${path.join(bac, "bin")}:${process.env.PATH ?? ""}`,
      TMPDIR: bac,
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, sortie: `${r.stdout}${r.stderr}` };
}

describe("restore-postgres-test-r2.sh : versions du client et du serveur", () => {
  const essayer = (pgRestore: string, psql: string, serveur: string) => {
    const bin = path.join(bac, "bin");
    poser(
      path.join(bin, "aws"),
      `echo aws >>"${bac}/appels"
case "$*" in *" ls "*) echo "2026-12-28 03:00:00 1 axion-ia-pg-daily-20261228-030000-h.dump.gz.enc" ;; *" cp "*) echo x > "\${@: -1}" ;; esac`,
    );
    poser(
      path.join(bin, "openssl"),
      `while [ $# -gt 0 ]; do [ "$1" = "-out" ] && echo x | gzip > "$2"; shift; done`,
    );
    poser(
      path.join(bin, "pg_restore"),
      `case "$1" in --version) echo "pg_restore (PostgreSQL) ${pgRestore} (Ubuntu)" ;; --list) seq 1 50 ;; esac`,
    );
    poser(
      path.join(bin, "psql"),
      `case "$*" in --version) echo "psql (PostgreSQL) ${psql}" ;; *server_version_num*) echo "${serveur}" ;; *) echo 5 ;; esac`,
    );
    return lancer("scripts/restore-postgres-test-r2.sh", {
      R2_ACCESS_KEY_ID: "x",
      R2_SECRET_ACCESS_KEY: "x",
      R2_ENDPOINT: "https://r2.invalid",
      R2_BUCKET_NAME: "b",
      BACKUP_ENCRYPTION_PASSPHRASE: "phrase-essai",
      DATABASE_URL_TEST: "postgresql://u:motdepasse@localhost:5432/essai",
    });
  };

  it("versions égales : elles sont affichées et l'essai continue jusqu'au bout", () => {
    const r = essayer("16.4", "16.9", "160010");
    expect(r.code, r.sortie).toBe(0);
    expect(r.sortie).toContain("client pg_restore 16, serveur 16");
    expect(r.sortie).toContain("client psql 16, serveur 16");
    expect(r.sortie).toContain("Drill OK");
  });

  it.each([
    ["pg_restore plus récent", "17.2", "16.4", "160010"],
    ["psql plus récent", "16.4", "18.1", "160010"],
    ["serveur plus récent", "16.4", "16.4", "170002"],
    ["version du client illisible", "?", "16.4", "160010"],
  ])("%s : échec avec le message, avant tout téléchargement", (_nom, pgRestore, psql, serveur) => {
    const r = essayer(pgRestore, psql, serveur);
    expect(r.code, r.sortie).toBe(1);
    expect(r.sortie).toContain("n'ont pas la même version majeure");
    expect(r.sortie).not.toContain("Drill OK");
    expect(r.sortie).not.toContain("motdepasse");
    expect(readdirSync(bac)).not.toContain("appels");
  });

  it("serveur illisible : échec", () => {
    const r = essayer("16.4", "16.4", "");
    expect(r.code, r.sortie).toBe(1);
    expect(r.sortie).toContain("illisible");
  });
});

describe("installer-client-postgres.sh", () => {
  const installer = () => {
    poser(path.join(bac, "bin/sudo"), `echo "$*" >>"${bac}/sudo"`);
    return lancer("scripts/ci/installer-client-postgres.sh", {
      PG_RACINE: path.join(bac, "pg"),
      GITHUB_PATH: path.join(bac, "github_path"),
    });
  };

  it("client présent : mis en tête du PATH, sans installation", () => {
    const bin = path.join(bac, "pg", String(MAJEURE), "bin");
    mkdirSync(bin, { recursive: true });
    for (const o of ["pg_restore", "psql"]) poser(path.join(bin, o), "echo ok");
    const r = installer();
    expect(r.code, r.sortie).toBe(0);
    expect(lire(path.relative(RACINE, path.join(bac, "github_path"))).trim()).toBe(bin);
    expect(readdirSync(bac)).not.toContain("sudo");
  });

  it("client absent et installation sans effet : échec", () => {
    const r = installer();
    expect(r.code, r.sortie).toBe(1);
    expect(r.sortie).toContain("introuvable");
    expect(readFileSync(path.join(bac, "sudo"), "utf8")).toContain(
      `install -y postgresql-client-${MAJEURE}`,
    );
  });
});

describe("workflows qui restaurent une copie", () => {
  const dossier = ".github/workflows";
  const restaurent = readdirSync(path.join(RACINE, dossier)).filter((f) =>
    /(bash|SCRIPT)[^\n]*(restore-postgres-test-r2|controle-copie-verrouillee)\.sh/.test(
      lire(`${dossier}/${f}`),
    ),
  );

  it("la liste n'est pas vide", () => {
    expect(restaurent).toEqual(
      expect.arrayContaining(["nightly.yml", "restore-drill-monthly.yml"]),
    );
  });

  it.each(restaurent)(
    "%s : client installé avant la restauration, base de la même version",
    (f) => {
      const texte = lire(`${dossier}/${f}`);
      const installation = texte.indexOf("run: bash scripts/ci/installer-client-postgres.sh");
      expect(installation).toBeGreaterThan(-1);
      expect(installation).toBeLessThan(texte.search(/bash scripts\/restore-postgres-test-r2\.sh/));
      const images = [...texte.matchAll(/image: \S*(?:pgvector:pg|postgres:)(\d+)/g)];
      expect(images.length).toBeGreaterThan(0);
      for (const image of images) expect(image[1], image[0]).toBe(MAJEURE);
    },
  );
});
