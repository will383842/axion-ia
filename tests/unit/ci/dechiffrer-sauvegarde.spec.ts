/**
 * Rotation de la phrase de sauvegarde : les archives déjà sur R2 restent chiffrées avec la phrase
 * précédente. Tout ce qui déchiffre essaie la courante puis `…_PRECEDENTE` ; le chiffrement ne change pas.
 *
 * On chiffre un petit fichier avec la fonction de la sauvegarde (`encrypt_aes`) ou avec openssl au défaut
 * (comme la sauvegarde Postgres), puis on lance les vrais scripts. `aws` et `pg_restore` sont remplacés.
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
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
  "s3api list-objects-v2")
    while [ $# -gt 0 ]; do [ "$1" = "--prefix" ] && p="$2"; shift; done
    (cd "$FAUX_R2" && ls "$p" | sed "s|^|$p|") |
      jq -R '[., 1, "e", "2020-01-01T00:00:00+00:00"]' | jq -sc . ;;
  *) exit 99 ;;
esac
`;

// Note seulement le texte envoyé à Telegram.
const FAUX_CURL = `#!/usr/bin/env bash
for a in "$@"; do case "$a" in text=*) printf '%s\\n' "$a" >>"$FAUX_R2/telegram" ;; esac; done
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
    ["psql", "#!/usr/bin/env bash\ncat >/dev/null\n"],
    ["curl", FAUX_CURL],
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

const TELEGRAM = { TELEGRAM_BOT_TOKEN: "x", TELEGRAM_CHAT_ID: "1" };
const ALERTE = "copie récente encore chiffrée avec la phrase précédente";
const telegram = () => {
  const f = path.join(bac, "r2/telegram");
  return existsSync(f) ? readFileSync(f, "utf8") : "";
};

describe(
  "alerte : la dernière copie utilise encore la phrase précédente",
  { timeout: DELAI },
  () => {
    const quotidienne = "postgres/daily/axion-ia-pg-daily-20260101-000000-essai.dump.gz.enc";
    const lancer = (env: Record<string, string>) => {
      rmSync(path.join(bac, "r2/telegram"), { force: true });
      return bash(`bash "${script("restore-postgres-test-r2.sh")}"`, { ...TELEGRAM, ...env });
    };

    it("dernière copie : avertissement et Telegram, sans échec", () => {
      archive(quotidienne, "defaut");
      const r = lancer(ROTATION);
      expect(r.code).toBe(0);
      expect(r.journal).toContain(`::warning::${ALERTE}`);
      expect(telegram()).toContain(ALERTE);
    });

    it("archive choisie à la main, ou phrase courante : aucun avertissement", () => {
      archive(quotidienne, "defaut");
      for (const env of [
        { ...ROTATION, DRILL_ARCHIVE: quotidienne },
        { ...COURANTE_A, BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: B },
        COURANTE_A,
      ]) {
        const r = lancer(env);
        expect(r.code).toBe(0);
        expect(r.tout).not.toContain(ALERTE);
        expect(telegram()).toContain("BACKUP-TEST-R2");
        expect(telegram()).not.toContain(ALERTE);
      }
    });

    const flux = (cle: string, env: Record<string, string>, suite = '>"$WORK/clair"') =>
      bash(
        `source "${script("backup-lib.sh")}"; source "${script("restore-drill-lib.sh")}"
       WORK="${bac}"; DERNIERE_CLE="${cle}"; lire_copie ${suite} || copie_illisible`,
        { ...TELEGRAM, DRILL_RESULTAT: path.join(bac, "resultat"), ...env },
      );

    it("Telegram en panne : l'avertissement reste, et aucun échec", () => {
      archive(quotidienne, "defaut");
      writeFileSync(path.join(bac, "bin/curl"), "#!/usr/bin/env bash\nexit 22\n");
      const r = lancer(ROTATION);
      expect(r.code).toBe(0);
      expect(r.journal).toContain(`::warning::${ALERTE}`);
    });

    it("test Postgres : avertissement en orange, message de fin « choisie à la main »", () => {
      archive(quotidienne, "defaut");
      lancer(ROTATION);
      expect(telegram()).toContain(`text=🟠 [BACKUP-TEST-R2] ${ALERTE}`);
      expect(telegram()).not.toContain("archive choisie");
      lancer({ ...ROTATION, DRILL_ARCHIVE: quotidienne });
      expect(telegram()).toContain("parse only, archive choisie à la main");
    });

    it("début coupé avant 4 Ko avec erreur : « lecture R2 en échec » et le code R2", () => {
      writeFileSync(
        path.join(bac, "bin/aws"),
        `#!/usr/bin/env bash
head -c 100 /dev/zero
echo "fatal error: An error occurred (SlowDown) when calling the GetObject operation: nom-secret.enc" >&2
exit 1
`,
      );
      const r = flux("nom-secret.enc", ROTATION);
      expect(r.code).toBe(1);
      expect(r.sortie).toContain("lecture R2 en échec");
      expect(r.journal).toContain("code 1 (SlowDown)");
      expect(r.tout).not.toContain("nom-secret");
      expect(r.tout).not.toContain("n'ouvrent cette archive");
    });

    it("test des secrets : avertissement, et le nom de l'archive reste hors du journal", () => {
      const cle = "secrets/axion-ia-secrets-20260101-000000-essai.tar.gz.enc";
      mkdirSync(path.join(bac, "r2/secrets"));
      mkdirSync(path.join(bac, "clair"));
      writeFileSync(path.join(bac, "clair/variables.env"), "X=1\n");
      execFileSync(
        "bash",
        [
          "-c",
          `source "${script("backup-lib.sh")}"; tar -C "${bac}/clair" -cf - . | gzip | encrypt_aes >"${bac}/r2/${cle}"`,
        ],
        { env: environnement(COURANTE_A) },
      );
      for (const choix of ["", cle]) {
        rmSync(path.join(bac, "r2/telegram"), { force: true });
        const r = bash(`bash "${script("restore-secrets-test-r2.sh")}"`, {
          ...TELEGRAM,
          ...ROTATION,
          DRILL_ARCHIVE: choix,
        });
        expect(r.code).toBe(2); // archive au format v1
        expect(r.tout).not.toContain("axion-ia-secrets-");
        if (choix === "") {
          expect(r.tout).toContain("du 20260101-000000 UTC");
          expect(r.journal).toContain(`::warning::${ALERTE}`);
          expect(telegram()).toContain(ALERTE);
        } else {
          expect(r.tout).toContain("choisie à la main dans secrets/");
          expect(r.tout).not.toContain(ALERTE);
        }
      }
    });

    it("test DocuSeal : avertissement en orange, nom masqué, « choisie à la main » à la fin", () => {
      const cle = "docuseal/daily/axion-ia-docuseal-daily-20260101-000000-essai.tar.gz.enc";
      mkdirSync(path.join(bac, "r2/docuseal/daily"), { recursive: true });
      mkdirSync(path.join(bac, "clair/docuseal"), { recursive: true });
      // Faux `sqlite3` : une table applicative d'une ligne.
      writeFileSync(
        path.join(bac, "bin/sqlite3"),
        `#!/usr/bin/env bash
case "$2" in *integrity_check*) echo ok ;; *sqlite_master*) echo submissions ;; *) echo 1 ;; esac
`,
      );
      chmodSync(path.join(bac, "bin/sqlite3"), 0o755);
      writeFileSync(path.join(bac, "clair/docuseal/db.sqlite3"), "x");
      execFileSync(
        "bash",
        [
          "-c",
          `source "${script("backup-lib.sh")}"; tar -C "${bac}/clair" -cf - . | gzip | encrypt_aes >"${bac}/r2/${cle}"`,
        ],
        { env: environnement(COURANTE_A) },
      );
      for (const choix of ["", cle]) {
        rmSync(path.join(bac, "r2/telegram"), { force: true });
        const r = bash(`bash "${script("restore-docuseal-test-r2.sh")}"`, {
          ...TELEGRAM,
          ...ROTATION,
          DRILL_ARCHIVE: choix,
        });
        expect(r.code).toBe(0);
        expect(r.tout).not.toContain("axion-ia-docuseal-");
        if (choix === "") {
          expect(r.tout).toContain("daily du 20260101-000000 UTC");
          expect(telegram()).toContain(`text=🟠 [DOCUSEAL-DRILL] ${ALERTE}`);
          expect(telegram()).not.toContain("archive choisie");
        } else {
          expect(r.tout).toContain("choisie à la main dans docuseal/daily/");
          expect(telegram()).toContain("signatures=1 pdf=absent, archive choisie à la main");
          expect(telegram()).not.toContain(ALERTE);
        }
      }
    });

    it.each(["secrets", "docuseal"])(
      "test %s : téléchargement refusé, seul le code R2 est affiché",
      (nom) => {
        writeFileSync(
          path.join(bac, "bin/aws"),
          `#!/usr/bin/env bash
echo "fatal error: An error occurred (AccessDenied) when calling the GetObject operation: nom-secret.enc" >&2
exit 1
`,
        );
        writeFileSync(path.join(bac, "bin/sqlite3"), "#!/usr/bin/env bash\n");
        chmodSync(path.join(bac, "bin/sqlite3"), 0o755);
        const r = bash(`bash "${script(`restore-${nom}-test-r2.sh`)}"`, {
          ...COURANTE_A,
          DRILL_ARCHIVE: `${nom}${nom === "docuseal" ? "/daily" : ""}/axion-ia-${nom}-nom-secret.tar.gz.enc`,
        });
        expect(r.code).toBe(1);
        expect(r.tout).toContain("(code 1 (AccessDenied))");
        expect(r.tout).not.toContain("nom-secret");
      },
    );

    it("lecture en flux : l'avertissement ne se mêle pas aux données", () => {
      archive("flux.enc", "lib");
      const r = flux("flux.enc", ROTATION, "");
      expect(r.sortie).toBe(CONTENU);
      expect(r.journal).toContain(`::warning::${ALERTE}`);
      expect(telegram()).toContain(ALERTE);
    });

    it.each([
      ["ratée", "absente.enc"],
      ["vide", "vide.enc"],
    ])("début de copie (lecture %s) : « lecture R2 en échec »", (_, cle) => {
      writeFileSync(path.join(bac, "r2/vide.enc"), "");
      for (const suite of ['>"$WORK/clair"', "| cat >/dev/null"]) {
        // Sans quoi le témoin du premier tour prouverait le second à sa place.
        rmSync(path.join(bac, "debut-rate"), { force: true });
        const r = flux(cle, ROTATION, suite);
        expect(r.code).toBe(1);
        expect(r.sortie).toContain("lecture R2 en échec");
        expect(r.tout).not.toContain("n'ouvrent cette archive");
        expect(readFileSync(path.join(bac, "resultat"), "utf8")).toMatch(/motif=r2_illisible\n$/);
      }
    });

    it("derniere_copie prend l'archive choisie, même ancienne, et la console ne reçoit rien", () => {
      archive(quotidienne, "lib");
      archive("postgres/monthly/axion-ia-pg-monthly-20200101-000000-essai.dump.gz.enc", "lib");
      const choisie = "postgres/monthly/axion-ia-pg-monthly-20200101-000000-essai.dump.gz.enc";
      const r = bash(
        `source "${script("backup-lib.sh")}"; source "${script("restore-drill-lib.sh")}"
       WORK="${bac}"; derniere_copie postgres/daily/ '^rien$'; echo "$DERNIERE_CLE"
       report_restore_drill passed 1 1 r2 latest-daily`,
        {
          ...TELEGRAM,
          DRILL_ARCHIVE: choisie,
          BACKUP_REPORT_URL: "https://console.invalid",
          BACKUP_INGEST_SECRET: "x",
        },
      );
      expect(r.code).toBe(0);
      expect(r.sortie).toContain(`${choisie}\n`);
      expect(r.sortie).toContain("Archive choisie à la main : résultat non envoyé à la console");
    });

    it("compte rendu : le message dit « archive choisie à la main »", () => {
      const lancerCompteRendu = (env: Record<string, string>) => {
        rmSync(path.join(bac, "r2/telegram"), { force: true });
        bash(`bash "${script("ci/drill-compte-rendu.sh")}" essai ESSAI ref 30 true`, {
          ...TELEGRAM,
          ...env,
        });
        return telegram();
      };
      expect(lancerCompteRendu({ DRILL_ARCHIVE: "postgres/x.enc" })).toContain(
        "archive choisie à la main",
      );
      expect(lancerCompteRendu({})).not.toContain("archive choisie");
    });

    const AVIS = "la phrase précédente ne sera pas essayée";

    it("backup-postgres-r2.sh --restore sans la bibliothèque du repli : le dit", () => {
      // Le script et sa bibliothèque commune seulement, comme sur le serveur.
      const seul = path.join(bac, "seul");
      mkdirSync(seul);
      for (const f of ["backup-postgres-r2.sh", "backup-lib.sh"]) {
        copyFileSync(script(f), path.join(seul, f));
      }
      archive("copie.enc", "defaut");
      const lancerSeul = (env: Record<string, string>) =>
        bash(`bash "${path.join(seul, "backup-postgres-r2.sh")}" --restore copie.enc`, {
          ...COURANTE_A,
          DATABASE_URL: "postgresql://x@localhost/x",
          DIRECT_URL: "",
          ...env,
        });
      expect(lancerSeul({ BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE: B }).journal).toContain(AVIS);
      expect(lancerSeul({}).journal).not.toContain(AVIS);
    });

    it("backup-postgres.sh : même avertissement (bloc extrait du script)", () => {
      // Le script entier est joué par `sauvegarde-storage-box.spec.ts` : ici, le bloc seul.
      const bloc = readFileSync(script("backup-postgres.sh"), "utf8").match(
        /^ {2}PHRASE_SAUVEGARDE_VAR=BACKUP_ENCRYPTION_PASSPHRASE\n[\s\S]*?^ {2}fi$/m,
      )?.[0];
      expect(bloc).toBeDefined();
      const jouer = (env: Record<string, string>) => {
        writeFileSync(path.join(bac, "bloc.sh"), `${bloc}\n`);
        return bash(`bash "${path.join(bac, "bloc.sh")}"`, env);
      };
      expect(jouer(ROTATION).journal).toContain(AVIS);
      expect(jouer(COURANTE_A).journal).toBe("");
    });
  },
);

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
