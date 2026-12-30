/**
 * Rotation de la phrase de sauvegarde : les archives déjà sur R2 restent chiffrées avec la phrase
 * précédente. Tout ce qui déchiffre essaie la courante puis `…_PRECEDENTE` ; le chiffrement ne change pas.
 *
 * On chiffre un petit fichier avec la fonction de la sauvegarde (`encrypt_aes`) ou avec openssl au défaut
 * (comme la sauvegarde Postgres), puis on lance les vrais scripts. `aws` et `pg_restore` sont remplacés.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const RACINE = process.cwd();
const script = (nom: string) => path.join(RACINE, "scripts", nom);
const A = "phrase-essai-A";
const B = "phrase-essai-B";
const DELAI = 60_000;
// Assez gros pour dépasser les 4 Ko lus pour choisir la phrase.
const CONTENU = Array.from({ length: 4000 }, (_, i) => `ligne d'essai ${(i * 7919) % 10007}`).join(
  "\n",
);

const FAUX_AWS = `#!/usr/bin/env bash
[ "$1" = "--endpoint-url" ] && shift 2
case "$1 $2" in
  "s3 ls") ls "$FAUX_R2/\${3#s3://b/}" | sed 's/^/2026-01-01 00:00:00 1 /' ;;
  "s3 cp") if [ "$4" = "-" ]; then cat "$FAUX_R2/\${3#s3://b/}"; else cp "$FAUX_R2/\${3#s3://b/}" "$4"; fi ;;
  *) exit 99 ;;
esac
`;

let bac: string;

beforeEach(() => {
  bac = mkdtempSync(path.join(tmpdir(), "phrase-"));
  mkdirSync(path.join(bac, "bin"));
  mkdirSync(path.join(bac, "r2/postgres/daily"), { recursive: true });
  mkdirSync(path.join(bac, "r2/postgres/monthly"), { recursive: true });
  for (const [nom, corps] of [
    ["aws", FAUX_AWS],
    ["pg_restore", "#!/usr/bin/env bash\nseq 1 20\n"],
  ] as const) {
    writeFileSync(path.join(bac, "bin", nom), corps);
    chmodSync(path.join(bac, "bin", nom), 0o755);
  }
});
afterEach(() => rmSync(bac, { recursive: true, force: true }));

function environnement(plus: Record<string, string>) {
  return {
    PATH: `${path.join(bac, "bin")}:${process.env.PATH}`,
    TMPDIR: bac,
    FAUX_R2: path.join(bac, "r2"),
    FAIL_COUNT_DIR: bac,
    R2_ACCESS_KEY_ID: "x",
    R2_SECRET_ACCESS_KEY: "x",
    R2_ENDPOINT: "https://r2.invalid",
    R2_BUCKET_NAME: "b",
    ...plus,
  } as unknown as NodeJS.ProcessEnv;
}

/** Chiffre CONTENU gzippé avec la phrase A. `lib` = 100 000 itérations, `defaut` = sauvegarde Postgres. */
function archive(nom: string, mode: "lib" | "defaut"): string {
  const f = path.join(bac, "r2", nom);
  const chiffre =
    mode === "lib"
      ? `source "${script("backup-lib.sh")}"; gzip | encrypt_aes`
      : "gzip | openssl enc -aes-256-cbc -salt -pbkdf2 -pass env:BACKUP_ENCRYPTION_PASSPHRASE";
  execFileSync("bash", ["-c", `{ ${chiffre}; } > "${f}"`], {
    input: CONTENU,
    env: environnement({ BACKUP_ENCRYPTION_PASSPHRASE: A }),
  });
  return f;
}

function bash(commande: string, plus: Record<string, string>) {
  const r = spawnSync("bash", ["-c", `set -euo pipefail; ${commande}`], {
    env: environnement(plus),
    encoding: "utf8",
  });
  const tout = `${r.stdout}${r.stderr}`;
  // (d) Aucune valeur de phrase dans la sortie, dans aucun scénario.
  expect(tout).not.toContain("phrase-essai");
  return { code: r.status, sortie: r.stdout, journal: r.stderr, tout };
}

const COURANTE_A = { BACKUP_ENCRYPTION_PASSPHRASE: A };
const ROTATION = {
  BACKUP_ENCRYPTION_PASSPHRASE: B,
  BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: A,
};
const SANS_PRECEDENTE = { BACKUP_ENCRYPTION_PASSPHRASE: B };

/** Comme un test de restauration : choix de la phrase, puis `decrypt_aes`. */
const relire = (f: string, env: Record<string, string>) =>
  bash(
    `source "${script("backup-lib.sh")}"; source "${script("lib-dechiffrer-sauvegarde.sh")}"
     choisir_phrase_sauvegarde "${f}"; decrypt_aes < "${f}" | gzip -dc`,
    env,
  );

describe("déchiffrement après rotation", { timeout: DELAI }, () => {
  it("(a) courante = A : réussit", () => {
    const f = archive("a.enc", "lib");
    const seul = relire(f, COURANTE_A);
    expect(seul.code).toBe(0);
    expect(seul.sortie).toBe(CONTENU);
    // Sans phrase précédente : rien de neuf au journal.
    expect(seul.journal).toBe("");
    const avec = relire(f, { ...COURANTE_A, BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: B });
    expect(avec.code).toBe(0);
    expect(avec.journal).toContain("phrase courante");
  });

  it("(b) courante = B, précédente = A : réussit et le dit", () => {
    const r = relire(archive("a.enc", "lib"), ROTATION);
    expect(r.code).toBe(0);
    expect(r.sortie).toBe(CONTENU);
    expect(r.journal).toContain("phrase précédente");
  });

  it("(c) courante = B, précédente absente ou vide : échoue proprement", () => {
    const f = archive("a.enc", "lib");
    for (const env of [
      SANS_PRECEDENTE,
      { ...SANS_PRECEDENTE, BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: "" },
    ]) {
      const r = relire(f, env);
      expect(r.code).not.toBe(0);
      expect(r.tout).not.toContain("phrase précédente");
      expect(r.sortie).not.toContain("ligne d'essai");
    }
  });

  it("aucune des deux ne convient : échec", () => {
    const r = relire(archive("a.enc", "lib"), {
      ...SANS_PRECEDENTE,
      BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: "phrase-essai-C",
    });
    expect(r.code).not.toBe(0);
    expect(r.journal).toContain("n'ouvrent cette archive");
  });

  it("le chiffrement n'utilise que la phrase courante", () => {
    const f = path.join(bac, "neuf.enc");
    bash(`source "${script("backup-lib.sh")}"; echo neuf | gzip | encrypt_aes > "${f}"`, ROTATION);
    expect(relire(f, SANS_PRECEDENTE).sortie).toBe("neuf\n");
    expect(relire(f, COURANTE_A).code).not.toBe(0);
  });

  it("lecture en flux (lire_copie)", () => {
    archive("flux.enc", "lib");
    const r = bash(
      `source "${script("backup-lib.sh")}"; source "${script("restore-drill-lib.sh")}"
       WORK="${bac}"; DERNIERE_CLE=flux.enc; lire_copie`,
      ROTATION,
    );
    expect(r.code).toBe(0);
    expect(r.sortie).toBe(CONTENU);
    expect(r.journal).toContain("phrase précédente");
  });
});

describe("restauration Postgres (vrai script)", { timeout: DELAI }, () => {
  const ancienne = "postgres/monthly/axion-ia-pg-monthly-essai.dump.gz.enc";
  const lancer = (env: Record<string, string>) =>
    bash(`bash "${script("restore-postgres-test-r2.sh")}"`, env);

  it("dernière archive, puis archive choisie, avec la phrase précédente", () => {
    archive("postgres/daily/axion-ia-pg-daily-20260101-000000-essai.dump.gz.enc", "defaut");
    archive(ancienne, "defaut");
    const derniere = lancer(ROTATION);
    expect(derniere.code).toBe(0);
    expect(derniere.tout).toContain("le quotidien du 20260101-000000 UTC");
    expect(derniere.tout).toContain("phrase précédente");

    const choisie = lancer({ ...ROTATION, DRILL_ARCHIVE: ancienne });
    expect(choisie.code).toBe(0);
    expect(choisie.tout).toContain("choisie à la main dans postgres/monthly/");
    // Journaux publics : le nom du fichier n'est jamais écrit.
    expect(choisie.tout).not.toContain("axion-ia-pg-");
  });

  it("sans phrase précédente : échec ; archive d'un autre composant : refus", () => {
    archive("postgres/daily/axion-ia-pg-daily-20260101-000000-essai.dump.gz.enc", "defaut");
    expect(lancer(SANS_PRECEDENTE).code).not.toBe(0);
    const r = lancer({ ...ROTATION, DRILL_ARCHIVE: "secrets/x.enc" });
    expect(r.code).not.toBe(0);
    expect(r.tout).toContain("n'est pas une archive postgres/");
  });
});

describe("workflows", () => {
  it.each([
    "crible-stock-articles",
    "nightly",
    "offres-retrait-ancien-slogan",
    "restore-drill-monthly",
    "retrait-mentions-financement",
    "retrait-prix-residuels",
  ])("%s : la phrase précédente accompagne la courante", (nom) => {
    const texte = readFileSync(path.join(RACINE, ".github/workflows", `${nom}.yml`), "utf8");
    const compter = (v: string) => texte.split(`${v}: \${{ secrets.${v} }}`).length - 1;
    expect(compter("BACKUP_ENCRYPTION_PASSPHRASE")).toBeGreaterThan(0);
    expect(compter("BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE")).toBe(
      compter("BACKUP_ENCRYPTION_PASSPHRASE"),
    );
  });
});
