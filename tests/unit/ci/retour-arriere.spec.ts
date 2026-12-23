/**
 * R15 : le script de retour arrière refuse ce qui est dangereux et n'agit qu'avec `--appliquer`.
 * `git` est réel (dépôt jetable) ; `curl`, `gh` et `docker` sont factices et journalisent.
 */
import { execFileSync, spawnSync } from "node:child_process";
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
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const SCRIPT = path.resolve("scripts/ops/retour-arriere.sh");
let dossier = "";
let bin = "";
const sha: Record<string, string> = {};

const git = (...a: string[]): string =>
  execFileSync("git", a, { cwd: dossier, encoding: "utf8" }).trim();

function commit(nom: string, fichier: string): void {
  mkdirSync(path.dirname(path.join(dossier, fichier)), { recursive: true });
  writeFileSync(path.join(dossier, fichier), nom);
  git("add", "-A");
  git("commit", "-qm", nom);
  sha[nom] = git("rev-parse", "HEAD");
}

function faux(nom: string, corps: string): void {
  const f = path.join(bin, nom);
  writeFileSync(f, `#!/usr/bin/env bash\necho "${nom} $*" >> "$JOURNAL"\n${corps}\n`);
  chmodSync(f, 0o755);
}

function lancer(args: string[], env: Record<string, string>) {
  const journal = path.join(dossier, "..", `${path.basename(dossier)}.journal`);
  rmSync(journal, { force: true });
  const r = spawnSync("bash", [SCRIPT, ...args], {
    cwd: dossier,
    encoding: "utf8",
    env: {
      NODE_ENV: "test",
      PATH: `${bin}:${process.env["PATH"]}`,
      HOME: dossier,
      JOURNAL: journal,
      COOLIFY_URL: "https://coolify.invalid",
      COOLIFY_API_TOKEN: "jeton-factice",
      COOLIFY_APP_UUID: "appfactice",
      ATTENTE_MAX_S: "0",
      ETAT_WORKFLOW: "disabled_manually",
      RUNS_EN_VOL: "0",
      ...env,
    },
  });
  return {
    code: r.status,
    sortie: `${r.stdout}${r.stderr}`,
    appels: existsSync(journal) ? readFileSync(journal, "utf8") : "",
  };
}

const rienEcrit = (appels: string): void => {
  expect(appels).not.toContain("imagetools create");
  expect(appels).not.toContain("-X POST");
};

beforeAll(() => {
  dossier = mkdtempSync(path.join(tmpdir(), "retour-"));
  bin = mkdtempSync(path.join(tmpdir(), "retour-bin-"));
  git("init", "-q");
  git("config", "user.email", "t@example.invalid");
  git("config", "user.name", "t");
  git("config", "commit.gpgsign", "false");
  commit("ancien", "a.txt");
  commit("migration", "prisma/migrations/2026_x/migration.sql");
  commit("bon", "b.txt");
  commit("casse", "c.txt");
  // La prod sert $PROD ; après un POST, elle sert la cible.
  faux(
    "curl",
    // Comme le vrai curl, lire l'entrée de `--config -` : sinon `printf | curl` meurt parfois (SIGPIPE).
    `case "$*" in *"--config -"*) cat > /dev/null ;; esac
case "$*" in
  *-sI*) if grep -q "deploy" "$JOURNAL" && grep -q -- "-X POST" "$JOURNAL"; then echo "x-axion-build-sha: $CIBLE"; else echo "x-axion-build-sha: $PROD"; fi ;;
  *) echo '{}' ;;
esac`,
  );
  faux("gh", `case "$*" in *runs*) echo "$RUNS_EN_VOL" ;; *) echo "$ETAT_WORKFLOW" ;; esac`);
  faux("docker", "exit 0");
});

afterAll(() => {
  rmSync(dossier, { recursive: true, force: true });
  rmSync(bin, { recursive: true, force: true });
});

describe("R15 : retour arrière", () => {
  const env = () => ({ PROD: sha["casse"]!, CIBLE: sha["bon"]! });

  it("sans --appliquer : contrôle seulement, aucune écriture", () => {
    const r = lancer([sha["bon"]!], env());
    expect(r.code).toBe(0);
    expect(r.sortie).toContain("Essai à blanc");
    rienEcrit(r.appels);
  });

  it("refuse si une migration sépare les deux versions", () => {
    const r = lancer([sha["ancien"]!, "--appliquer"], env());
    expect(r.code).not.toBe(0);
    expect(r.sortie).toContain("migration");
    rienEcrit(r.appels);
  });

  it.each([
    ["mise en ligne non désactivée", { ETAT_WORKFLOW: "active" }],
    ["mise en ligne en cours", { RUNS_EN_VOL: "1" }],
    ["version en ligne illisible", { PROD: "" }],
  ])("refuse : %s", (_n, x) => {
    const r = lancer([sha["bon"]!, "--appliquer"], { ...env(), ...x });
    expect(r.code).not.toBe(0);
    rienEcrit(r.appels);
  });

  it("refuse une cible qui n'est pas plus ancienne que la prod", () => {
    const r = lancer([sha["casse"]!, "--appliquer"], env());
    expect(r.code).not.toBe(0);
    rienEcrit(r.appels);
  });

  it("lit la version en ligne sans passer par le cache du CDN", () => {
    const r = lancer([sha["bon"]!, "--appliquer"], env());
    const lectures = r.appels.split("\n").filter((l) => l.startsWith("curl -sI"));
    expect(lectures.length).toBeGreaterThan(1);
    for (const l of lectures) expect(l).toMatch(/\/fr\?retour=\d+/);
  });

  it("applique : réétiquette l'image, déploie, sans jeton dans les arguments", () => {
    const r = lancer([sha["bon"]!, "--appliquer"], env());
    expect(r.sortie).toContain("servie");
    expect(r.code).toBe(0);
    expect(r.appels).toContain(
      `imagetools create -t ghcr.io/will383842/axion-ia:latest ghcr.io/will383842/axion-ia:sha-${sha["bon"]!.slice(0, 7)}`,
    );
    expect(r.appels).toContain("-X POST");
    expect(r.appels).not.toContain("jeton-factice");
  });
});
