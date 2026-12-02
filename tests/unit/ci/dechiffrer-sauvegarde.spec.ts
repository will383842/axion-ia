/**
 * Rotation de BACKUP_ENCRYPTION_PASSPHRASE : les archives déjà sur R2 restent chiffrées avec
 * l'ancienne passphrase. `dechiffrer_sauvegarde` essaie la courante puis la précédente, sans
 * jamais passer une passphrase en argument (`-pass env:NOM`).
 *
 * Aucune passphrase réelle : tout est tiré au hasard à l'exécution.
 *
 * Mutation qui rougit : remettre `-pass "pass:…"` dans un script de restauration, ou retirer la
 * variable _PRECEDENTE d'un bloc env de workflow.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const LIB = join(process.cwd(), "scripts", "lib-dechiffrer-sauvegarde.sh");
const SKIP = process.platform === "win32";

let dossier = "";
const courante = randomBytes(24).toString("hex");
const ancienne = randomBytes(24).toString("hex");
const autre = randomBytes(24).toString("hex");
const CONTENU = "contenu-de-test-" + randomBytes(8).toString("hex");

function chiffrer(passphrase: string, iter: "100000" | "defaut", sortie: string): void {
  const gz = spawnSync("gzip", ["-c"], { input: CONTENU });
  const args = ["enc", "-aes-256-cbc", "-pbkdf2", "-salt", "-pass", "env:P_TEST", "-out", sortie];
  if (iter === "100000") args.splice(4, 0, "-iter", "100000");
  const r = spawnSync("openssl", args, {
    input: gz.stdout,
    env: { ...process.env, P_TEST: passphrase },
  });
  expect(r.status).toBe(0);
}

function lancer(
  entree: string,
  sortie: string,
  env: Record<string, string>,
  ordre = "",
): { code: number; out: string; err: string } {
  const r = spawnSync(
    "bash",
    [
      "-c",
      `source "${LIB}"; dechiffrer_sauvegarde "$1" "$2" ${ordre}; c=$?; echo "AVEC=\${DECHIFFREE_AVEC:-}"; exit $c`,
      "x",
      entree,
      sortie,
    ],
    { env: { PATH: process.env.PATH ?? "", ...env }, encoding: "utf8" },
  );
  return { code: r.status ?? -1, out: r.stdout, err: r.stderr };
}

describe.skipIf(SKIP)("lib-dechiffrer-sauvegarde.sh", () => {
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), "dechiff-"));
  });
  afterAll(() => {
    rmSync(dossier, { recursive: true, force: true });
  });

  it("déchiffre avec la passphrase courante", () => {
    const enc = join(dossier, "a.enc");
    chiffrer(courante, "100000", enc);
    const sortie = join(dossier, "a.gz");
    const r = lancer(enc, sortie, {
      BACKUP_ENCRYPTION_PASSPHRASE: courante,
      BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: ancienne,
    });
    expect(r.code).toBe(0);
    expect(r.out).toContain("AVEC=courante");
    expect(r.err).toContain("courante");
    expect(r.err).toContain("100000");
    expect(r.err).not.toContain(courante);
    expect(r.err).not.toContain(ancienne);
    expect(r.out).not.toContain(courante);
  });

  it("retombe sur la passphrase précédente (iter 100000)", () => {
    const enc = join(dossier, "b.enc");
    chiffrer(ancienne, "100000", enc);
    const r = lancer(enc, join(dossier, "b.gz"), {
      BACKUP_ENCRYPTION_PASSPHRASE: courante,
      BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: ancienne,
    });
    expect(r.code).toBe(0);
    expect(r.out).toContain("AVEC=précédente");
    expect(r.err).toContain("précédente");
    expect(r.err).not.toContain(ancienne);
  });

  it("retombe sur la précédente avec les itérations par défaut", () => {
    const enc = join(dossier, "c.enc");
    chiffrer(ancienne, "defaut", enc);
    const sortie = join(dossier, "c.gz");
    const r = lancer(enc, sortie, {
      BACKUP_ENCRYPTION_PASSPHRASE: courante,
      BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: ancienne,
    });
    expect(r.code).toBe(0);
    expect(r.out).toContain("AVEC=précédente");
    expect(r.err).toContain("défaut");
    const gunzip = spawnSync("gunzip", ["-c", sortie], { encoding: "utf8" });
    expect(gunzip.stdout).toBe(CONTENU);
  });

  it("accepte l'ordre « defaut » en premier", () => {
    const enc = join(dossier, "d.enc");
    chiffrer(courante, "defaut", enc);
    const r = lancer(
      enc,
      join(dossier, "d.gz"),
      { BACKUP_ENCRYPTION_PASSPHRASE: courante },
      "defaut",
    );
    expect(r.code).toBe(0);
    expect(r.out).toContain("AVEC=courante");
  });

  it("échoue (code non nul) si aucune passphrase ne convient", () => {
    const enc = join(dossier, "e.enc");
    chiffrer(autre, "100000", enc);
    const sortie = join(dossier, "e.gz");
    const r = lancer(enc, sortie, {
      BACKUP_ENCRYPTION_PASSPHRASE: courante,
      BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: ancienne,
    });
    expect(r.code).not.toBe(0);
    expect(r.out).toContain("AVEC=\n");
    expect(r.err + r.out).not.toContain(courante);
    expect(r.err + r.out).not.toContain(ancienne);
    expect(r.err + r.out).not.toContain(autre);
  });

  it("n'a qu'un candidat si la précédente est vide", () => {
    const enc = join(dossier, "f.enc");
    chiffrer(ancienne, "100000", enc);
    const r = lancer(enc, join(dossier, "f.gz"), {
      BACKUP_ENCRYPTION_PASSPHRASE: courante,
      BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: "",
    });
    expect(r.code).not.toBe(0);
  });

  it("ignore une précédente identique à la courante", () => {
    const enc = join(dossier, "g.enc");
    chiffrer(courante, "100000", enc);
    const r = lancer(enc, join(dossier, "g.gz"), {
      BACKUP_ENCRYPTION_PASSPHRASE: courante,
      BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: courante,
    });
    expect(r.code).toBe(0);
    expect(r.out).toContain("AVEC=courante");
  });
});

describe("scripts de restauration : aucune passphrase en argument", () => {
  it.each([
    "scripts/restore-postgres-test-r2.sh",
    "scripts/restore-docuseal-test-r2.sh",
    "scripts/restore-secrets-test-r2.sh",
    "scripts/restore-postgres-test.sh",
  ])("%s n'utilise pas -pass et source la bibliothèque", (chemin) => {
    const code = readFileSync(join(process.cwd(), chemin), "utf8")
      .split("\n")
      .filter((l) => !l.trimStart().startsWith("#"))
      .join("\n");
    expect(code).not.toMatch(/-pass\b/);
    expect(code).toContain("lib-dechiffrer-sauvegarde.sh");
    expect(code).toContain("dechiffrer_sauvegarde");
  });
});

describe("workflows : la passphrase précédente accompagne la courante", () => {
  const WORKFLOWS = [
    "restore-drill-monthly.yml",
    "nightly.yml",
    "crible-stock-articles.yml",
    "retrait-mentions-financement.yml",
    "retrait-prix-residuels.yml",
  ];

  it.each(WORKFLOWS)("%s : chaque bloc env a _PRECEDENTE", (nom) => {
    const lignes = readFileSync(join(process.cwd(), ".github", "workflows", nom), "utf8").split(
      /\r?\n/,
    );
    let trouves = 0;
    lignes.forEach((ligne, i) => {
      const m = /^(\s+)BACKUP_ENCRYPTION_PASSPHRASE:/.exec(ligne);
      if (!m) return;
      trouves += 1;
      const indent = m[1]!;
      let ok = false;
      for (const sens of [-1, 1]) {
        for (let j = i + sens; j >= 0 && j < lignes.length; j += sens) {
          const l = lignes[j]!;
          if (l.trim() === "") break;
          const ind = /^(\s*)/.exec(l)![1]!;
          if (ind.length < indent.length) break;
          if (
            ind === indent &&
            l.trim().startsWith("BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE:") &&
            l.includes("secrets.BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE")
          )
            ok = true;
        }
      }
      expect(ok, `${nom} ligne ${i + 1}`).toBe(true);
    });
    expect(trouves).toBeGreaterThan(0);
  });
});
