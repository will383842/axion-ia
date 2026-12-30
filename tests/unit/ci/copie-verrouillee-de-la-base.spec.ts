/**
 * Garde : seconde copie quotidienne de la base (bucket verrouillé), et tubes des sauvegardes.
 *
 * Les scripts RÉELS sont exécutés, avec de faux `aws`, `pg_dump`, `curl`, `docker`… placés en tête
 * du PATH. Ce qui est vérifié :
 *   - la seconde copie ne change ni le code de sortie, ni la première copie, ni le compte rendu ;
 *   - rien n'est jamais supprimé dans le bucket verrouillé ;
 *   - le contrôle nocturne avertit tant que rien n'est arrivé, exige la copie à partir d'une date,
 *     échoue si elle est trop vieille, et prévient par Telegram ;
 *   - la restauration d'essai ne publie que des nombres et des catégories d'erreurs ;
 *   - un export en échec n'est plus déclaré réussi, et un fichier disparu pendant l'archivage ne fait
 *     pas perdre la sauvegarde des fichiers.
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
case "$*" in *api.telegram.org*) [ "\${FAUX_TELEGRAM_ECHOUE:-}" = "1" ] && exit 22 ;; esac
while [ $# -gt 0 ]; do
  if [ "$1" = "-o" ]; then cp "${RACINE}/scripts/backup-lib.sh" "$2"; fi
  shift
done`,
  );
  poser("apk", "exit 0");
  // Seule la date du jour peut être simulée ; tout autre appel va au vrai `date`.
  poser(
    "date",
    `if [ "$*" = "-u +%Y-%m-%d" ] && [ -n "\${FAUX_JOUR:-}" ]; then echo "$FAUX_JOUR"; exit 0; fi
PATH="\${PATH#*:}" exec date "$@"`,
  );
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
const telegrams = (appels: string[]): string[] =>
  appels.filter((a) => a.includes("api.telegram.org"));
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

  const TELEGRAM = { TELEGRAM_BOT_TOKEN: "jeton", TELEGRAM_CHAT_ID: "salon" };
  const unMessage = (appels: string[], motif: RegExp): void => {
    expect(telegrams(appels)).toHaveLength(1);
    expect(telegrams(appels)[0]).toMatch(motif);
  };

  it("aucune copie, avant la date butoir : avertit, prévient, code 0, aucune restauration", () => {
    const r = lancer(SCRIPT, [], {
      ...avecRestauration(),
      ...TELEGRAM,
      FAUX_JOUR: "2027-01-01",
    });
    expect(r.code, r.sortie).toBe(0);
    expect(r.sortie).toMatch(/::warning::.*aucune copie/i);
    expect(r.sortie).toContain("2027-01-02");
    expect(r.appels.join("\n")).not.toContain("restauration ");
    unMessage(r.appels, /aucune copie/i);
  });

  it.each(["2027-01-02", "2027-06-15"])("aucune copie le %s : échec, sans réglage", (FAUX_JOUR) => {
    const r = lancer(SCRIPT, [], { ...avecRestauration(), ...TELEGRAM, FAUX_JOUR });
    expect(r.code, r.sortie).toBe(1);
    expect(r.sortie).toMatch(/::error::.*aucune copie/i);
    unMessage(r.appels, /aucune copie/i);
  });

  it("la date butoir se règle par variable ; vide, elle garde sa valeur", () => {
    const essai = (date: string) =>
      lancer(SCRIPT, [], {
        ...avecRestauration(),
        FAUX_JOUR: "2027-01-10",
        COPIE_VERROUILLEE_EXIGEE_DES: date,
      }).code;
    expect(essai("2027-01-11")).toBe(0);
    expect(essai("2027-01-10")).toBe(1);
    expect(essai("")).toBe(1);
  });

  it.each(["demain", "2027-13-45"])("date butoir illisible (%s) : échec", (date) => {
    const r = lancer(SCRIPT, [], {
      ...avecRestauration(),
      ...TELEGRAM,
      COPIE_VERROUILLEE_EXIGEE_DES: date,
    });
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("::error::");
    unMessage(r.appels, /date/i);
  });

  it("aucune copie alors qu'elle est exigée avant la date butoir : échec", () => {
    const r = lancer(SCRIPT, [], {
      ...avecRestauration(),
      FAUX_JOUR: "2026-12-28",
      COPIE_VERROUILLEE_EXIGEE: "true",
    });
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("::error::");
  });

  it("bucket illisible : échec, ce n'est pas « aucune copie »", () => {
    const r = lancer(SCRIPT, [], { ...avecRestauration(), ...TELEGRAM, FAUX_LS_ERREUR: "1" });
    expect(r.code).toBe(1);
    expect(r.sortie).toMatch(/::error::.*illisible/);
    unMessage(r.appels, /illisible/);
  });

  it("copie récente : restaurée depuis le bucket verrouillé", () => {
    const r = lancer(SCRIPT, [], { ...avecRestauration(), FAUX_LS: `${ligne(51)}\n${ligne(3)}` });
    expect(r.code, r.sortie).toBe(0);
    expect(r.appels).toContain(`restauration ${VERROUILLE}`);
  });

  it("copie de 25 h : acceptée ; de 26 h ou plus : échec", () => {
    const ok = lancer(SCRIPT, [], { ...avecRestauration(), FAUX_LS: ligne(25) });
    expect(ok.code, ok.sortie).toBe(0);
    const r = lancer(SCRIPT, [], {
      ...avecRestauration(),
      ...TELEGRAM,
      FAUX_LS: `${ligne(51)}\n${ligne(27)}`,
    });
    expect(r.code).toBe(1);
    expect(r.sortie).toMatch(/::error::.*27 h \(maximum 26 h\)/);
    unMessage(r.appels, /27 h/);
  });

  it("restauration en échec : échec, même code, message envoyé", () => {
    const r = lancer(SCRIPT, [], { ...avecRestauration(3), ...TELEGRAM, FAUX_LS: ligne(3) });
    expect(r.code).toBe(3);
    unMessage(r.appels, /restauration/i);
  });

  it("copie saine : aucun message du contrôle lui-même", () => {
    const r = lancer(SCRIPT, [], { ...avecRestauration(), ...TELEGRAM, FAUX_LS: ligne(3) });
    expect(r.code, r.sortie).toBe(0);
    expect(telegrams(r.appels)).toHaveLength(0);
  });

  it("Telegram en panne : le résultat ne change pas", () => {
    const panne = { ...avecRestauration(), ...TELEGRAM, FAUX_TELEGRAM_ECHOUE: "1" };
    expect(lancer(SCRIPT, [], { ...panne, FAUX_JOUR: "2027-01-01" }).code).toBe(0);
    expect(lancer(SCRIPT, [], { ...panne, FAUX_JOUR: "2027-01-02" }).code).toBe(1);
    expect(lancer(SCRIPT, [], { ...panne, ...avecRestauration(3), FAUX_LS: ligne(3) }).code).toBe(
      3,
    );
  });

  it("nom de fichier inattendu : échec, jamais un avertissement", () => {
    const r = lancer(SCRIPT, [], { ...avecRestauration(), FAUX_LS: "2026-12-28 03:00:00 1 autre" });
    expect(r.code).toBe(1);
  });

  it("date impossible dans le nom : échec expliqué", () => {
    const r = lancer(SCRIPT, [], {
      ...avecRestauration(),
      ...TELEGRAM,
      FAUX_LS: "2026-12-28 03:00:00 1 axion-ia-pg-daily-20261399-030000-h.dump.gz.enc",
    });
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("::error::");
    expect(telegrams(r.appels)).toHaveLength(1);
  });
});

describe("restore-postgres-test-r2.sh : la table articles est exigée", () => {
  const SCRIPT = "scripts/restore-postgres-test-r2.sh";
  const essayer = (
    articles: string,
    env: Record<string, string> = {},
    journalPg = "",
    code = 0,
  ) => {
    writeFileSync(path.join(dossier, "pg.log"), journalPg);
    poser(
      "openssl",
      `while [ $# -gt 0 ]; do [ "$1" = "-out" ] && echo x | gzip > "$2"; shift; done`,
    );
    poser(
      "pg_restore",
      `if [ "$1" = "--version" ]; then echo "pg_restore (PostgreSQL) 16.4"; exit 0; fi
if [ "$1" = "--list" ]; then seq 1 50; exit 0; fi
echo "pg_restore [\${PGOPTIONS:-}]" >> "$FAUX_JOURNAL"
cat "${path.join(dossier, "pg.log")}" >&2; exit ${code}`,
    );
    poser(
      "psql",
      `case "$*" in --version) echo "psql (PostgreSQL) 16.4" ;; *server_version_num*) echo 160004 ;; *"FROM articles;"*) ${articles === "ERROR" ? "exit 1" : `echo ${articles}`} ;; *) echo 5 ;; esac`,
    );
    // Le faux `aws` ne télécharge rien : on pose le fichier demandé.
    poser(
      "aws",
      `case "$*" in *" ls "*) echo "2026-12-28 03:00:00 1 axion-ia-pg-daily-20261228-030000-h.dump.gz.enc" ;; *" cp "*) echo x > "\${@: -1}" ;; esac`,
    );
    return lancer(SCRIPT, [], { DATABASE_URL_TEST: "postgresql://faux/essai", ...env });
  };

  const CONNUE = `pg_restore: while INITIALIZING:
pg_restore: error: could not execute query: ERROR:  unrecognized configuration parameter "transaction_timeout"
Command was: SET transaction_timeout = 0;
`;
  const DOUBLON = `pg_restore: error: COPY failed for table "table_privee": ERROR:  duplicate key value violates unique constraint "cle_privee"
DETAIL:  Key (email)=(personne@exemple.invalid) already exists.
CONTEXT:  COPY table_privee, line 12
`;
  const fin = (n: number): string => `pg_restore: warning: errors ignored on restore: ${n}\n`;
  const STRICT = { RESTAURATION_STRICTE: "true" };

  it("erreurs de restauration : un nombre et des catégories, jamais le journal", () => {
    const r = essayer("12", {}, CONNUE + DOUBLON + fin(2), 1);
    expect(r.code, r.sortie).toBe(0);
    expect(r.sortie).toMatch(/2 erreur\(s\)/);
    expect(r.sortie).toContain("23505");
    expect(r.sortie).toContain("42704");
    expect(r.sortie).not.toMatch(
      /DETAIL|CONTEXT|Command was|personne@|table_privee|cle_privee|\.dump|\.enc/,
    );
  });

  it("le journal du serveur d'essai ne reçoit aucune erreur ni requête", () => {
    const r = essayer("12");
    const appel = r.appels.find((a) => a.startsWith("pg_restore ["));
    expect(appel).toContain("log_min_messages=panic");
    expect(appel).toContain("log_min_error_statement=panic");
  });

  it("mode strict, sans erreur : succès", () => {
    const r = essayer("12", STRICT);
    expect(r.code, r.sortie).toBe(0);
  });

  it.each([
    ["l'ancienne erreur tolérée de transaction_timeout", CONNUE + fin(1), 1],
    ["une autre erreur", DOUBLON + fin(1), 1],
    ["l'erreur connue et une autre", CONNUE + DOUBLON + fin(2), 1],
    [
      "un autre paramètre inconnu",
      CONNUE.replaceAll("transaction_timeout", "autre_parametre") + fin(1),
      1,
    ],
    ["un arrêt sans message", "", 1],
    ["un arrêt après l'erreur connue, sans bilan", CONNUE, 1],
    ["plus d'erreurs annoncées que lues", CONNUE + fin(2), 1],
    ["un arrêt forcé", CONNUE + fin(1), 137],
  ])("mode strict, %s : échec, même si les tables sont remplies", (_nom, texte, code) => {
    const r = essayer(
      "12",
      { ...STRICT, TELEGRAM_BOT_TOKEN: "j", TELEGRAM_CHAT_ID: "s" },
      texte,
      code,
    );
    expect(r.code, r.sortie).toBe(1);
    expect(telegrams(r.appels)).toHaveLength(1);
    expect(r.sortie).not.toContain("personne@");
  });

  it("sans l'option, une erreur de restauration n'arrête pas l'essai", () => {
    expect(essayer("12", {}, DOUBLON + fin(1), 1).code).toBe(0);
  });

  it("l'option est posée aux deux étapes du nightly, à l'essai mensuel, et nulle part ailleurs", () => {
    const workflows = path.join(RACINE, ".github/workflows");
    for (const f of readdirSync(workflows)) {
      const n = readFileSync(path.join(workflows, f), "utf8").split(
        'RESTAURATION_STRICTE: "true"',
      ).length;
      const attendu: Record<string, number> = {
        "nightly.yml": 2,
        "restore-drill-monthly.yml": 1,
      };
      expect(n - 1, f).toBe(attendu[f] ?? 0);
    }
  });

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
    expect(job).toContain("COPIE_VERROUILLEE_EXIGEE_DES: ${{ vars.COPIE_VERROUILLEE_EXIGEE_DES }}");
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
    // La console refusait déjà ce type : voir sauvegardes-echecs-visibles.spec.ts.
    expect(comptesRendus(r.appels)).toHaveLength(0);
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

  const disparus = (n: number): string =>
    Array.from({ length: n }, (_, i) => `tar: ./cv/p${i}: No such file or directory\\n`).join("") +
    "tar: error exit delayed from previous errors\\n";

  it("fichiers : 20 disparus passent, 21 font échouer", () => {
    tar(disparus(20), 1);
    const passe = lancer(FICHIERS, ["daily"]);
    expect(passe.code, passe.sortie).toBe(0);
    writeFileSync(journal, "");
    tar(disparus(21), 1);
    const r = lancer(FICHIERS, ["daily"]);
    expect(r.code).not.toBe(0);
    expect(envois(r.appels)).toHaveLength(0);
    expect(comptesRendus(r.appels)).toHaveLength(1);
    expect(comptesRendus(r.appels)[0]).toContain('"status":"failed"');
    expect(r.sortie).toMatch(/21 fichier\(s\) disparu/);
  });

  /** Chaque passage de `tar` est compté ; les `n` premiers tombent sur un fichier raccourci. */
  const tarRaccourci = (n: number) =>
    poser(
      "tar",
      `echo "tar" >> "$FAUX_JOURNAL"
if [ "$(grep -c '^tar$' "$FAUX_JOURNAL")" -le ${n} ]; then echo coupe; echo "tar: short read" >&2; exit 1; fi
echo archive`,
    );
  const passages = (appels: string[]) => appels.filter((a) => a === "tar").length;

  it("fichiers : un fichier raccourci pendant la lecture, le second essai réussit", () => {
    tarRaccourci(1);
    const r = lancer(FICHIERS, ["daily"]);
    expect(r.code, r.sortie).toBe(0);
    expect(passages(r.appels)).toBe(2);
    expect(envois(r.appels)).toHaveLength(1);
    expect(comptesRendus(r.appels)[0]).toContain('"status":"success"');
  });

  it("fichiers : raccourci deux fois, échec rapporté, pas de troisième essai", () => {
    tarRaccourci(9);
    const r = lancer(FICHIERS, ["daily"]);
    expect(r.code).not.toBe(0);
    expect(passages(r.appels)).toBe(2);
    expect(envois(r.appels)).toHaveLength(0);
    expect(comptesRendus(r.appels)).toHaveLength(1);
    expect(comptesRendus(r.appels)[0]).toContain('"status":"failed"');
  });

  it("fichiers : une autre erreur ne donne pas de second essai", () => {
    poser("tar", `echo tar >> "$FAUX_JOURNAL"; echo "tar: ./a: I/O error" >&2; exit 1`);
    const r = lancer(FICHIERS, ["daily"]);
    expect(r.code).not.toBe(0);
    expect(passages(r.appels)).toBe(1);
  });
});

describe("run-r2-backup.sh : les réglages Telegram atteignent le conteneur", () => {
  const QUOTIDIEN = "scripts/vps/run-r2-backup.sh";
  // Le script de sauvegarde est remplacé : seul ce qui traverse `docker run` est regardé.
  const essayer = (env: Record<string, string> = {}) => {
    poser(
      "docker",
      `case "$1" in
  ps) echo app-test ;;
  exec)
    case "$4" in TELEGRAM_*) [ "\${FAUX_SANS_TELEGRAM:-}" = "1" ] && exit 1 ;; esac
    echo "valeur-$4" ;;
  run) printf 'arg %s\\n' "$@" >> "$FAUX_JOURNAL"; exit "\${FAUX_CODE:-0}" ;;
esac`,
    );
    return lancer(QUOTIDIEN, ["daily"], env);
  };

  it("transmis quand ils existent", () => {
    const r = essayer();
    expect(r.code, r.sortie).toBe(0);
    for (const v of ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"])
      expect(r.appels).toContain(`arg ${v}=valeur-${v}`);
  });

  it("absents : la sauvegarde part quand même", () => {
    const r = essayer({ FAUX_SANS_TELEGRAM: "1" });
    expect(r.code, r.sortie).toBe(0);
    expect(r.appels).toContain("arg TELEGRAM_BOT_TOKEN=");
    expect(r.appels).toContain("arg postgres:16-alpine");
  });

  it("le code de sortie de la sauvegarde est rendu tel quel", () => {
    expect(essayer({ FAUX_CODE: "7" }).code).toBe(7);
  });
});
