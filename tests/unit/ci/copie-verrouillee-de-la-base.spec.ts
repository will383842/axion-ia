/**
 * Garde : seconde copie quotidienne de la base (bucket verrouillé), et tubes des sauvegardes.
 *
 * Les scripts RÉELS sont exécutés, avec de faux `aws`, `pg_dump`, `curl`, `docker`… placés en tête
 * du PATH. Ce qui est vérifié :
 *   - la seconde copie ne change ni le code de sortie, ni la première copie, ni le compte rendu ;
 *   - rien n'est jamais supprimé dans le bucket verrouillé ;
 *   - le contrôle nocturne avertit tant que rien n'est arrivé, puis échoue si la copie est trop vieille ;
 *   - un export en échec n'est plus déclaré réussi, et un fichier disparu pendant l'archivage ne fait
 *     pas perdre la sauvegarde des fichiers.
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

const RACINE = process.cwd();
const VERROUILLE = "axion-ia-backups-base-immutable";
const PRINCIPAL = "seau-principal";

let dossier: string;
let faux: string;
let journal: string;

function poser(nom: string, corps: string): void {
  const chemin = path.join(faux, nom);
  writeFileSync(chemin, `#!/usr/bin/env bash\n${corps}\n`);
  chmodSync(chemin, 0o755);
}

beforeEach(() => {
  dossier = mkdtempSync(path.join(tmpdir(), "copie-verrouillee-"));
  faux = path.join(dossier, "bin");
  journal = path.join(dossier, "appels.log");
  mkdirSync(faux);
  writeFileSync(journal, "");

  poser(
    "aws",
    `echo "aws $*" >> "$FAUX_JOURNAL"
case "$*" in
  *${VERROUILLE}*)
    [ -n "\${FAUX_LENTEUR:-}" ] && exec sleep "$FAUX_LENTEUR"
    if [ "\${FAUX_SECONDE_ECHOUE:-}" = "1" ]; then echo "AccessDenied" >&2; exit 1; fi ;;
esac
case "$*" in
  *" ls "*)
    if [ -n "\${FAUX_LS_ERREUR:-}" ]; then echo "AccessDenied" >&2; exit 254; fi
    if [ -z "\${FAUX_LS:-}" ]; then
      case "$*" in *${VERROUILLE}*) exit 1 ;; esac
      FAUX_LS="2026-12-28 03:00:00 1 deja-la"
    fi
    printf '%s\\n' "$FAUX_LS" ;;
esac
exit 0`,
  );
  poser("pg_dump", `[ "\${FAUX_DUMP_ECHOUE:-}" = "1" ] && exit 1; echo dump-de-test`);
  poser(
    "curl",
    `echo "curl $*" >> "$FAUX_JOURNAL"
while [ $# -gt 0 ]; do
  if [ "$1" = "-o" ]; then cp "${RACINE}/scripts/backup-lib.sh" "$2"; fi
  shift
done`,
  );
  poser("apk", "exit 0");
  poser(
    "docker",
    `case "$1" in
  ps) echo app-test ;;
  exec) echo "valeur-$4" ;;
  inspect) exit 0 ;;
  run)
    shift
    while [ $# -gt 0 ]; do
      case "$1" in
        -e) export "\${2?}"; shift 2 ;;
        -c) script="$2"; shift 2 ;;
        *) shift ;;
      esac
    done
    export FAIL_COUNT_DIR="$FAUX_TMP"
    mkdir -p "$FAUX_TMP/scripts"
    exec bash -c "\${script//\\/tmp\\//$FAUX_TMP/}" ;;
esac`,
  );
});

afterEach(() => rmSync(dossier, { recursive: true, force: true }));

function lancer(script: string, args: string[] = [], env: Record<string, string> = {}) {
  const debut = Date.now();
  const r = spawnSync("bash", [path.join(RACINE, script), ...args], {
    encoding: "utf8",
    timeout: 25_000,
    env: {
      PATH: `${faux}:${process.env.PATH ?? ""}`,
      TMPDIR: dossier,
      FAUX_JOURNAL: journal,
      FAUX_TMP: path.join(dossier, "tmp"),
      FAIL_COUNT_FILE: path.join(dossier, "echecs.log"),
      DATABASE_URL: "postgresql://faux/base?schema=public",
      BACKUP_ENCRYPTION_PASSPHRASE: "phrase-de-test",
      R2_ACCESS_KEY_ID: "a",
      R2_SECRET_ACCESS_KEY: "b",
      R2_BUCKET_NAME: PRINCIPAL,
      R2_ENDPOINT: "https://r2.invalid",
      BACKUP_REPORT_URL: "https://site.invalid",
      BACKUP_INGEST_SECRET: "c",
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  return {
    code: r.status,
    sortie: `${r.stdout}${r.stderr}`,
    duree: Date.now() - debut,
    appels: readFileSync(journal, "utf8").split("\n").filter(Boolean),
  };
}

const copies = (appels: string[], seau: string): string[] =>
  appels.filter((a) => a.includes(" s3 cp ") && a.includes(`s3://${seau}/`));
const comptesRendus = (appels: string[]): string[] =>
  appels.filter((a) => a.includes("/api/internal/backups"));
const cle = (appel: string): string => /s3:\/\/[^/]+\/(\S+)/.exec(appel)![1]!;

describe("backup-postgres-r2.sh : seconde copie verrouillée", () => {
  const SCRIPT = "scripts/backup-postgres-r2.sh";

  it("copie le même fichier sous la même clé, après la première copie et son compte rendu", () => {
    const r = lancer(SCRIPT, ["daily"]);
    expect(r.code, r.sortie).toBe(0);
    const premiere = copies(r.appels, PRINCIPAL);
    const seconde = copies(r.appels, VERROUILLE);
    expect(premiere).toHaveLength(1);
    expect(seconde).toHaveLength(1);
    expect(cle(seconde[0]!)).toBe(cle(premiere[0]!));
    const rendu = r.appels.indexOf(comptesRendus(r.appels)[0]!);
    expect(rendu).toBeGreaterThan(r.appels.indexOf(premiere[0]!));
    expect(r.appels.indexOf(seconde[0]!)).toBeGreaterThan(rendu);
  });

  it("seconde copie en échec : code 0, première copie faite, compte rendu de succès envoyé", () => {
    const r = lancer(SCRIPT, ["daily"], { FAUX_SECONDE_ECHOUE: "1" });
    expect(r.code, r.sortie).toBe(0);
    expect(copies(r.appels, PRINCIPAL)).toHaveLength(1);
    expect(copies(r.appels, VERROUILLE)).toHaveLength(1);
    expect(comptesRendus(r.appels)).toHaveLength(1);
    expect(comptesRendus(r.appels)[0]).toContain('"status":"success"');
    expect(r.sortie).toMatch(/Seconde copie .*non faite/);
    expect(existsSync(path.join(dossier, "echecs.log"))).toBe(false);
  });

  it("seconde copie bloquée : coupée au délai, code 0", () => {
    const r = lancer(SCRIPT, ["daily"], { FAUX_LENTEUR: "20", COPIE_VERROUILLEE_DELAI_S: "1" });
    expect(r.code, r.sortie).toBe(0);
    expect(r.duree).toBeLessThan(15_000);
    expect(comptesRendus(r.appels)).toHaveLength(1);
    expect(r.sortie).toMatch(/Seconde copie .*non faite/);
  }, 30_000);

  it("export en échec : code non nul, aucune copie nulle part", () => {
    const r = lancer(SCRIPT, ["daily"], { FAUX_DUMP_ECHOUE: "1" });
    expect(r.code).not.toBe(0);
    expect(r.appels.filter((a) => a.includes(" s3 cp "))).toHaveLength(0);
  });

  it.each(["weekly", "monthly"])("%s : pas de seconde copie", (type) => {
    const r = lancer(SCRIPT, ["--type", type]);
    expect(r.code, r.sortie).toBe(0);
    expect(copies(r.appels, PRINCIPAL)).toHaveLength(1);
    expect(r.appels.join("\n")).not.toContain(VERROUILLE);
  });

  it("la rotation supprime dans le bucket principal, jamais dans le bucket verrouillé", () => {
    const FAUX_LS = Array.from({ length: 10 }, (_, i) => `2026-12-1${i} 03:00:00 1 f${i}`).join(
      "\n",
    );
    const r = lancer(SCRIPT, ["daily"], { FAUX_LS });
    const suppressions = r.appels.filter((a) => / rm /.test(a));
    expect(suppressions).toHaveLength(3);
    for (const s of suppressions) expect(s).toContain(`s3://${PRINCIPAL}/`);
    for (const a of r.appels.filter((x) => x.includes(VERROUILLE))) expect(a).toContain(" s3 cp ");
  });
});

describe("controle-copie-verrouillee.sh : âge puis restauration", () => {
  const SCRIPT = "scripts/controle-copie-verrouillee.sh";
  const ligne = (heures: number): string => {
    const d = new Date(Date.now() - heures * 3_600_000).toISOString();
    const tag = d.slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
    return `${d.slice(0, 10)} 03:00:00 64000000 axion-ia-pg-daily-${tag}-hote.dump.gz.enc`;
  };
  const RESTAURATION = "restauration-test.sh";
  const avecRestauration = (code = 0): Record<string, string> => {
    const chemin = path.join(dossier, RESTAURATION);
    writeFileSync(chemin, `echo "restauration $R2_BUCKET_NAME" >> "$FAUX_JOURNAL"; exit ${code}\n`);
    return { SCRIPT_RESTAURATION: chemin };
  };

  it("jamais aucune copie : avertit, code 0, aucune restauration", () => {
    const r = lancer(SCRIPT, [], avecRestauration());
    expect(r.code, r.sortie).toBe(0);
    expect(r.sortie).toMatch(/::warning::.*aucune copie/i);
    expect(r.appels.join("\n")).not.toContain("restauration ");
  });

  it("aucune copie alors qu'elle est exigée : échec", () => {
    const r = lancer(SCRIPT, [], { ...avecRestauration(), COPIE_VERROUILLEE_EXIGEE: "true" });
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("::error::");
  });

  it("bucket illisible : échec, ce n'est pas « aucune copie »", () => {
    const r = lancer(SCRIPT, [], { ...avecRestauration(), FAUX_LS_ERREUR: "1" });
    expect(r.code).toBe(1);
    expect(r.sortie).toMatch(/::error::.*illisible/);
  });

  it("copie récente : restaurée depuis le bucket verrouillé", () => {
    const r = lancer(SCRIPT, [], { ...avecRestauration(), FAUX_LS: `${ligne(51)}\n${ligne(3)}` });
    expect(r.code, r.sortie).toBe(0);
    expect(r.appels).toContain(`restauration ${VERROUILLE}`);
  });

  it("copie de plus de 30 h : échec", () => {
    const r = lancer(SCRIPT, [], { ...avecRestauration(), FAUX_LS: `${ligne(55)}\n${ligne(31)}` });
    expect(r.code).toBe(1);
    expect(r.sortie).toMatch(/::error::.*31 h/);
  });

  it("restauration en échec : échec", () => {
    const r = lancer(SCRIPT, [], { ...avecRestauration(3), FAUX_LS: ligne(3) });
    expect(r.code).not.toBe(0);
  });

  it("nom de fichier inattendu : échec, jamais un avertissement", () => {
    const r = lancer(SCRIPT, [], { ...avecRestauration(), FAUX_LS: "2026-12-28 03:00:00 1 autre" });
    expect(r.code).toBe(1);
  });
});

describe("restore-postgres-test-r2.sh : la table articles est exigée", () => {
  const SCRIPT = "scripts/restore-postgres-test-r2.sh";
  const essayer = (articles: string) => {
    poser(
      "openssl",
      `while [ $# -gt 0 ]; do [ "$1" = "-out" ] && echo x | gzip > "$2"; shift; done`,
    );
    poser("pg_restore", `[ "$1" = "--list" ] && seq 1 50; exit 0`);
    poser(
      "psql",
      `case "$*" in *"FROM articles;"*) ${articles === "ERROR" ? "exit 1" : `echo ${articles}`} ;; *) echo 5 ;; esac`,
    );
    // Le faux `aws` ne télécharge rien : on pose le fichier demandé.
    poser(
      "aws",
      `case "$*" in *" ls "*) echo "2026-12-28 03:00:00 1 axion-ia-pg-daily-20261228-030000-h.dump.gz.enc" ;; *" cp "*) echo x > "\${@: -1}" ;; esac`,
    );
    return lancer(SCRIPT, [], { DATABASE_URL_TEST: "postgresql://faux/essai" });
  };

  it("articles remplie : succès", () => {
    const r = essayer("12");
    expect(r.code, r.sortie).toBe(0);
  });

  it.each(["0", "ERROR"])(
    "articles = %s alors que les autres tables sont remplies : échec",
    (n) => {
      const r = essayer(n);
      expect(r.code, r.sortie).toBe(1);
    },
  );

  it("chaque table comptée existe au schéma", () => {
    const script = readFileSync(path.join(RACINE, SCRIPT), "utf8");
    const tables = [.../TABLES=\(([\s\S]*?)\)/.exec(script)![1]!.matchAll(/"([a-z_]+)"/g)];
    expect(tables.length).toBeGreaterThan(1);
    const schema = readFileSync(path.join(RACINE, "prisma/schema.prisma"), "utf8");
    for (const [, t] of tables) expect(schema).toContain(`@@map("${t}")`);
  });
});

describe("nightly.yml : le contrôle est branché", () => {
  const yml = readFileSync(path.join(RACINE, ".github/workflows/nightly.yml"), "utf8");
  const job = /\n {2}backup-drill:\n([\s\S]*?)\n {2}[a-z-]+:\n/.exec(yml)![1]!;

  it("base jetable avec pgvector", () => {
    expect(job).toMatch(/image: \S*pgvector\/pgvector:pg16/);
    expect(job).not.toMatch(/image: \S*postgres:16-alpine/);
  });

  it("la seconde copie est contrôlée même si la première restauration échoue, sur une autre base", () => {
    const etape = job.slice(job.indexOf("controle-copie-verrouillee.sh") - 2500);
    expect(job).toContain("bash scripts/controle-copie-verrouillee.sh");
    expect(etape).toMatch(/if: \$\{\{ !cancelled\(\) \}\}/);
    expect(job).toContain("localhost:5432/axionia_drill_verrouillee");
    expect(job).not.toContain("continue-on-error");
  });
});

describe("run-pg-hourly-backup.sh et run-files-backup.sh : un tube cassé n'est plus un succès", () => {
  const HORAIRE = "scripts/vps/run-pg-hourly-backup.sh";
  const FICHIERS = "scripts/vps/run-files-backup.sh";
  const envois = (appels: string[]) => appels.filter((a) => a.includes(" s3 cp "));

  it("horaire : cas normal", () => {
    const r = lancer(HORAIRE);
    expect(r.code, r.sortie).toBe(0);
    expect(envois(r.appels)).toHaveLength(1);
    expect(comptesRendus(r.appels)[0]).toContain('"status":"success"');
  });

  it("horaire : export en échec, rien n'est envoyé, l'échec est rapporté", () => {
    const r = lancer(HORAIRE, [], { FAUX_DUMP_ECHOUE: "1" });
    expect(r.code).not.toBe(0);
    expect(envois(r.appels)).toHaveLength(0);
    expect(comptesRendus(r.appels)).toHaveLength(1);
    expect(comptesRendus(r.appels)[0]).toContain('"status":"failed"');
  });

  const tar = (stderr: string, code: number) =>
    poser("tar", `echo archive; printf '%b' '${stderr}' >&2; exit ${code}`);

  it("fichiers : cas normal", () => {
    tar("", 0);
    const r = lancer(FICHIERS, ["daily"]);
    expect(r.code, r.sortie).toBe(0);
    expect(envois(r.appels)).toHaveLength(1);
  });

  it("fichiers : un fichier disparu pendant l'archivage ne fait pas perdre la sauvegarde", () => {
    tar(
      "tar: ./cv/nom-prive.pdf: No such file or directory\\ntar: error exit delayed from previous errors\\n",
      1,
    );
    const r = lancer(FICHIERS, ["daily"]);
    expect(r.code, r.sortie).toBe(0);
    expect(envois(r.appels)).toHaveLength(1);
    expect(comptesRendus(r.appels)[0]).toContain('"status":"success"');
    expect(r.sortie).toMatch(/1 fichier\(s\) disparu/);
    expect(r.sortie).not.toContain("nom-prive");
  });

  it.each([
    [
      "erreur de lecture",
      "tar: ./cv/a: I/O error\\ntar: error exit delayed from previous errors\\n",
    ],
    ["archivage interrompu sans message", ""],
    ["archive coupée", "tar: ./cv/a: No such file or directory\\ntar: short read\\n"],
  ])("fichiers : %s, rien n'est envoyé, l'échec est rapporté", (_nom, stderr) => {
    tar(stderr, 1);
    const r = lancer(FICHIERS, ["daily"]);
    expect(r.code).not.toBe(0);
    expect(envois(r.appels)).toHaveLength(0);
    expect(comptesRendus(r.appels)[0]).toContain('"status":"failed"');
  });
});
