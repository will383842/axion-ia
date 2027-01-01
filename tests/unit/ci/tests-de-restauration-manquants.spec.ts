/**
 * Les quatre tests de restauration ajoutés le 2026-12-28 : Plausible Postgres, Plausible ClickHouse,
 * fichiers déposés, pièces légales.
 *
 * On lance les VRAIS scripts sur de FAUSSES archives, fabriquées comme le fait la sauvegarde
 * (`encrypt_aes` de `backup-lib.sh`, `tar`, `gzip`). `aws`, `docker`, `psql`, `pg_restore` et `curl` sont
 * remplacés. Le faux `aws` refuse tout ce qui n'est pas une lecture : un test de restauration n'écrit
 * jamais dans R2. Chaque nom de fichier porte la marque `NOM-SECRET` : elle ne doit jamais sortir.
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const RACINE = process.cwd();
const LIB = path.join(RACINE, "scripts/backup-lib.sh");
const DELAI = 60_000;
const MARQUE = "NOM-SECRET";
const ENTRE_PARENTHESES = "NomDeFamille";

let bac: string;
let env: NodeJS.ProcessEnv;

const FAUX_AWS = `#!/usr/bin/env python3
import datetime, hashlib, json, os, shutil, sys
a = sys.argv[1:]
racine = os.environ["FAUX_R2"]
open(os.path.join(racine, "journal"), "a").write(" ".join(a) + "\\n")
if a[0] == "--endpoint-url": a = a[2:]
def erreur(code):
    # Un nom de pièce peut porter des parenthèses : elles ne doivent pas passer pour un code.
    sys.stderr.write("download failed: s3://b/Contrat (${ENTRE_PARENTHESES}).pdf ")
    if code == "coupure": sys.stderr.write("Connection was closed\\n"); sys.exit(1)
    sys.stderr.write("An error occurred (%s) when calling X on ${MARQUE}\\n" % code); sys.exit(254)
if os.environ.get("FAUX_R2_ERREUR"): erreur(os.environ["FAUX_R2_ERREUR"])
def opt(n): return a[a.index(n) + 1]
if a[:2] == ["s3api", "list-objects-v2"]:
    base = os.path.join(racine, opt("--bucket")); out = []
    for d, _, fs in os.walk(base):
        for f in fs:
            p = os.path.join(d, f); k = os.path.relpath(p, base)
            if not k.startswith(opt("--prefix")): continue
            t = datetime.datetime.fromtimestamp(os.path.getmtime(p), datetime.timezone.utc)
            etag = hashlib.md5(open(p, "rb").read()).hexdigest()
            parties = os.environ.get("FAUX_ETAG_PARTIES")
            if parties and parties in k and opt("--bucket") == "verrou": etag += "-2"
            out.append([k, os.path.getsize(p), '"%s"' % etag, t.strftime("%Y-%m-%dT%H:%M:%S+00:00")])
    print(json.dumps(out or None)); sys.exit(0)
if a[:2] == ["s3", "cp"]:
    pos = [x for x in a[2:] if not x.startswith("--")]
    if pos[0].startswith("s3://") and not pos[1].startswith("s3://"):
        p = os.path.join(racine, pos[0][5:])
        if not os.path.exists(p): erreur("404")
        with open(p, "rb") as f:
            if pos[1] == "-": shutil.copyfileobj(f, sys.stdout.buffer)
            else: shutil.copyfileobj(f, open(pos[1], "wb"))
        sys.exit(0)
sys.stderr.write("ECRITURE REFUSEE\\n"); sys.exit(99)
`;

function executable(nom: string, contenu: string) {
  const f = path.join(bac, "bin", nom);
  writeFileSync(f, contenu);
  chmodSync(f, 0o755);
}

const bash = (commande: string) => execFileSync("bash", ["-c", commande], { env, cwd: bac });

/** Horodatage du nom de l'archive, `heures` avant maintenant. */
const horodatage = (heures = 2) =>
  new Date(Date.now() - heures * 3_600_000)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace("T", "-")
    .slice(0, 15);

function objet(bucket: string, cle: string, contenu: string | Buffer, ageHeures = 100) {
  const f = path.join(bac, "r2", bucket, cle);
  mkdirSync(path.dirname(f), { recursive: true });
  writeFileSync(f, contenu);
  const t = Date.now() / 1000 - ageHeures * 3600;
  utimesSync(f, t, t);
}

/** Chiffre la sortie de `commande` avec la fonction de la sauvegarde elle-même. */
function archive(cle: string, commande: string) {
  const f = path.join(bac, "r2/copies", cle);
  mkdirSync(path.dirname(f), { recursive: true });
  bash(`source "${LIB}"; { ${commande}; } | gzip | encrypt_aes > "${f}"`);
}

function lancer(script: string, plus: Partial<NodeJS.ProcessEnv> = {}) {
  const r = spawnSync("bash", [path.join(RACINE, "scripts", script)], {
    env: { ...env, ...plus },
    encoding: "utf8",
  });
  const sortie = `${r.stdout}${r.stderr}`;
  // Journaux publics : aucun nom de fichier, aucune phrase secrète, dans aucun scénario.
  expect(sortie).not.toContain(MARQUE);
  expect(sortie).not.toContain(ENTRE_PARENTHESES);
  expect(sortie).not.toContain("phrase-de-test");
  const f = path.join(bac, "resultat");
  return { code: r.status, sortie, resultat: existsSync(f) ? readFileSync(f, "utf8") : "" };
}

const appelsR2 = () => readFileSync(path.join(bac, "r2/journal"), "utf8");

beforeEach(() => {
  bac = mkdtempSync(path.join(tmpdir(), "restauration-"));
  for (const d of ["bin", "r2/copies", "r2/verrou"])
    mkdirSync(path.join(bac, d), { recursive: true });
  env = {
    ...process.env,
    PATH: `${path.join(bac, "bin")}:${process.env.PATH}`,
    TMPDIR: bac,
    FAUX_R2: path.join(bac, "r2"),
    R2_ACCESS_KEY_ID: "x",
    R2_SECRET_ACCESS_KEY: "x",
    R2_ENDPOINT: "https://r2.invalid",
    R2_BUCKET_NAME: "copies",
    R2_BUCKET_IMMUTABLE: "verrou",
    BACKUP_ENCRYPTION_PASSPHRASE: "phrase-de-test",
    DRILL_RESULTAT: path.join(bac, "resultat"),
    FAIL_COUNT_DIR: bac,
    TELEGRAM_BOT_TOKEN: "",
    BACKUP_INGEST_SECRET: "",
    // Posés ici : en CI, ces tests tournent eux-mêmes sur une branche.
    GITHUB_ACTIONS: "true",
    GITHUB_REF: "refs/heads/main",
  };
  executable("aws", FAUX_AWS);
});
afterEach(() => rmSync(bac, { recursive: true, force: true }));

/** Les cas que les trois archives chiffrées doivent toutes refuser. */
function casCommuns(script: string, cle: (h?: number) => string, fabriquer: () => void) {
  it("aucune copie : échec « copie_absente »", () => {
    const r = lancer(script);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=copie_absente");
  });
  it("accès refusé : ne se lit pas comme une copie absente", () => {
    const r = lancer(script, { FAUX_R2_ERREUR: "AccessDenied" });
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=r2_illisible");
    expect(r.sortie).toContain("(AccessDenied)");
  });
  it("coupure sans code d'erreur : échec, et aucun morceau de nom dans le journal", () => {
    const r = lancer(script, { FAUX_R2_ERREUR: "coupure" });
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=r2_illisible");
  });
  it("copie de zéro octet : échec « copie_vide »", () => {
    objet("copies", cle(), "");
    const r = lancer(script);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=copie_vide");
  });
  it("copie trop ancienne : échec « copie_perimee »", () => {
    objet("copies", cle(200), "x");
    const r = lancer(script);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=copie_perimee");
  });
  it("copie illisible (octets quelconques) : échec", () => {
    objet("copies", cle(), Buffer.alloc(4096, 7));
    const r = lancer(script);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=copie_illisible");
  });
  it("mauvaise phrase secrète, puis copie tronquée : échec", () => {
    fabriquer();
    const faux = lancer(script, { BACKUP_ENCRYPTION_PASSPHRASE: "autre" });
    expect(faux.code).toBe(1);
    expect(faux.resultat).toContain("motif=copie_illisible");
    const f = path.join(bac, "r2/copies", cle());
    writeFileSync(f, readFileSync(f).subarray(0, -32));
    const r = lancer(script);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=copie_illisible");
  });
}

describe("fichiers déposés", { timeout: DELAI }, () => {
  const SCRIPT = "restore-files-test-r2.sh";
  const H = horodatage();
  const cle = (h?: number) =>
    `files/daily/axion-ia-files-daily-${h ? horodatage(h) : H}-vps.tar.gz.enc`;
  const depot = (chemin: string, contenu: string | Buffer) => {
    const f = path.join(bac, "data", chemin);
    mkdirSync(path.dirname(f), { recursive: true });
    writeFileSync(f, contenu);
  };
  const remplir = () => {
    for (let i = 0; i < 12; i++) depot(`cv/${MARQUE}-${i}.pdf`, `%PDF-1.7 ${i} ${"x".repeat(600)}`);
    depot(`console-docs/${MARQUE}.docx`, "PK\x03\x04 docx");
    depot(`reviews-media/${MARQUE}.txt`, "avis");
    depot(`image-bank/${MARQUE}/a.webp`, "RIFF1234WEBP");
  };
  const fabriquer = (suite = "") => {
    remplir();
    archive(cle(), `tar -C "${bac}/data" -cf - . ${suite}`);
  };

  casCommuns(SCRIPT, cle, () => fabriquer());

  it("archive saine : succès, nombre exact de fichiers, lecture seule, rien laissé sur le disque", () => {
    fabriquer();
    const r = lancer(SCRIPT);
    expect(r.sortie).toContain("✅");
    expect(r.code).toBe(0);
    expect(r.resultat).toContain("lignes=15");
    // En flux : l'archive n'est jamais posée sur le disque.
    expect(appelsR2()).toMatch(/s3 cp s3:\/\/\S+ - --only-show-errors$/m);
    expect(readdirSync(bac).filter((f) => f.startsWith("drill-"))).toEqual([]);
  });

  // `run-files-backup.sh` n'a pas `pipefail` : un `tar` tué en route donne une archive bien chiffrée,
  // bien compressée… et coupée. Ni openssl ni gzip ne le voient.
  it("tar coupé AVANT compression : échec, même coupé juste à la fin d'un fichier", () => {
    fabriquer("| head -c 3072");
    expect(lancer(SCRIPT)).toMatchObject({ code: 1 });
    // 512 (en-tête) + 1 bloc de données : coupure exacte entre deux membres.
    rmSync(path.join(bac, "data"), { recursive: true });
    for (const d of ["cv", "console-docs", "reviews-media", "image-bank"])
      depot(`${d}/a.txt`, "abc");
    archive(cle(), `tar -C "${bac}/data" -b1 -cf - . | head -c -1024`);
    const r = lancer(SCRIPT);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=copie_illisible");
  });

  it("dossiers présents mais vides : échec « copie_vide »", () => {
    for (const d of ["cv", "console-docs", "reviews-media", "image-bank"])
      mkdirSync(path.join(bac, "data", d), { recursive: true });
    archive(cle(), `tar -C "${bac}/data" -cf - .`);
    const r = lancer(SCRIPT);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=copie_vide");
  });

  // Un volume renommé est recréé vide par Docker : le dossier est là, les fichiers non.
  it.each(["cv", "console-docs", "image-bank"])(
    "%s présent mais vide : échec « stockage_vide »",
    (stockage) => {
      remplir();
      rmSync(path.join(bac, "data", stockage), { recursive: true });
      mkdirSync(path.join(bac, "data", stockage));
      archive(cle(), `tar -C "${bac}/data" -cf - .`);
      const r = lancer(SCRIPT);
      expect(r.code).toBe(1);
      expect(r.resultat).toContain("motif=stockage_vide");
      expect(r.sortie).toContain(`attendu mais vide : ${stockage}`);
    },
  );

  it("stockage attendu qui ne contient que des fichiers de zéro octet : échec", () => {
    remplir();
    depot(`console-docs/${MARQUE}.docx`, "");
    archive(cle(), `tar -C "${bac}/data" -cf - .`);
    expect(lancer(SCRIPT).resultat).toContain("motif=stockage_vide");
  });

  it("stockages facultatifs vides : avertissement, pas d'échec", () => {
    remplir();
    rmSync(path.join(bac, "data/reviews-media"), { recursive: true });
    for (const d of ["reviews-media", "editorial-media", "guides-reseau"])
      mkdirSync(path.join(bac, "data", d));
    archive(cle(), `tar -C "${bac}/data" -cf - .`);
    const r = lancer(SCRIPT);
    expect(r.code).toBe(0);
    expect(r.sortie.match(/::warning::/g)).toHaveLength(3);
  });

  it("un stockage attendu manque : échec « stockage_absent »", () => {
    remplir();
    rmSync(path.join(bac, "data/cv"), { recursive: true });
    archive(cle(), `tar -C "${bac}/data" -cf - .`);
    const r = lancer(SCRIPT);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=stockage_absent");
  });

  it("échantillon rempli de zéros : échec « echantillon_illisible »", () => {
    remplir();
    for (let i = 0; i < 12; i++) depot(`cv/${MARQUE}-${i}.pdf`, Buffer.alloc(700));
    archive(cle(), `tar -C "${bac}/data" -cf - .`);
    const r = lancer(SCRIPT);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=echantillon_illisible");
  });
});

describe("pièces légales", { timeout: DELAI }, () => {
  const SCRIPT = "restore-documents-test-r2.sh";
  const paire = (cle: string, contenu: string, age = 100) => {
    objet("copies", cle, contenu, age);
    objet("verrou", `files_documents/${cle}`, contenu, age);
  };
  const remplir = () => {
    for (let i = 0; i < 30; i++) paire(`documents/2026/${MARQUE} ${i}.pdf`, `%PDF ${i}`);
    for (let i = 0; i < 3; i++) paire(`emargement/2026/${MARQUE}-${i}.png`, `png ${i}`);
  };

  it("vingt pièces identiques à leur source : succès, en lecture seule", () => {
    remplir();
    const r = lancer(SCRIPT);
    expect(r.sortie).toContain("✅");
    expect(r.code).toBe(0);
    expect(r.resultat).toContain("lignes=20");
    // Les petits préfixes ne sont pas noyés par le plus gros : les 3 émargements y sont.
    expect(appelsR2().match(/s3 cp s3:\/\/copies\/emargement\//g)).toHaveLength(3);
  });

  it("copie dont le contenu diffère : échec « copie_differente »", () => {
    for (let i = 0; i < 5; i++) paire(`documents/${MARQUE}-${i}.pdf`, `%PDF ${i}`);
    objet("verrou", `files_documents/documents/${MARQUE}-3.pdf`, "%PDF X");
    const r = lancer(SCRIPT);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=copie_differente");
  });

  it("pièce régénérée : la version déposée à côté (`.__e<empreinte>`) est acceptée", () => {
    objet("copies", `documents/${MARQUE}.pdf`, "%PDF nouveau");
    objet("verrou", `files_documents/documents/${MARQUE}.pdf`, "%PDF ancien");
    const md5 = bash(`printf '%s' '%PDF nouveau' | md5sum | cut -c1-32`).toString().trim();
    objet("verrou", `files_documents/documents/${MARQUE}.pdf.__e${md5}`, "%PDF nouveau");
    expect(lancer(SCRIPT).code).toBe(0);
  });

  /** 400 pièces saines : une seule fautive a 5 % de chances d'être tirée au sort. */
  const beaucoup = () => {
    for (let i = 0; i < 400; i++) paire(`documents/${MARQUE}-${i}.pdf`, `%PDF ${i}`);
  };

  it("pièce régénérée jamais recopiée : échec même hors des vingt tirées", () => {
    beaucoup();
    objet("copies", `documents/${MARQUE}-7.pdf`, "%PDF regenere");
    for (let i = 0; i < 3; i++) {
      const r = lancer(SCRIPT);
      expect(r.code).toBe(1);
      expect(r.resultat).toContain("motif=copie_differente");
    }
  });

  it("empreinte R2 différente mais contenu identique (copie en plusieurs parties) : succès", () => {
    beaucoup();
    const r = lancer(SCRIPT, { FAUX_ETAG_PARTIES: `${MARQUE}-7.pdf` });
    expect(r.code).toBe(0);
    // La pièce douteuse est comparée EN PLUS des vingt.
    expect(r.resultat).toContain("lignes=21");
    expect(r.sortie).toContain("1 à vérifier");
  });

  it("limite de temps atteinte avant la fin des vérifications : jamais vert", () => {
    beaucoup();
    const r = lancer(SCRIPT, { FAUX_ETAG_PARTIES: MARQUE, DRILL_COMPARAISON_MAX_S: "1" });
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=verification_incomplete");
  });

  it("aucune pièce dans `documents` : échec « source_vide », même avec un émargement", () => {
    paire(`emargement/${MARQUE}.png`, "png");
    const r = lancer(SCRIPT);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=source_vide");
  });

  it("copie manquante : échec « copie_absente », même hors des vingt tirées", () => {
    remplir();
    objet("copies", `documents/${MARQUE}-seule.pdf`, "%PDF");
    const r = lancer(SCRIPT);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=copie_absente");
  });

  it("copie de zéro octet : échec", () => {
    paire(`documents/${MARQUE}.pdf`, "%PDF");
    objet("verrou", `files_documents/documents/${MARQUE}.pdf`, "");
    expect(lancer(SCRIPT).code).toBe(1);
  });

  it("pièce déposée depuis le dernier passage du miroir : pas une faute", () => {
    remplir();
    objet("copies", `documents/${MARQUE}-neuve.pdf`, "%PDF", 3);
    expect(lancer(SCRIPT).code).toBe(0);
  });

  it("aucune pièce à la source, accès refusé, même compartiment : trois échecs distincts", () => {
    expect(lancer(SCRIPT).resultat).toContain("motif=source_vide");
    expect(lancer(SCRIPT, { FAUX_R2_ERREUR: "AccessDenied" }).resultat).toContain(
      "motif=r2_illisible",
    );
    expect(lancer(SCRIPT, { R2_BUCKET_IMMUTABLE: "copies" }).resultat).toContain(
      "motif=destination_identique_a_la_source",
    );
  });

  it("les préfixes contrôlés sont ceux du miroir", () => {
    const lire = (f: string) =>
      readFileSync(path.join(RACINE, "scripts", f), "utf8").match(/^PREFIXES=\((.*)\)$/m)?.[1];
    expect(lire(SCRIPT)).toBeTruthy();
    expect(lire(SCRIPT)).toBe(lire("backup-documents-r2.sh"));
  });
});

describe("Plausible Postgres", { timeout: DELAI }, () => {
  const SCRIPT = "restore-plausible-pg-test-r2.sh";
  const H = horodatage();
  const cle = (h?: number) =>
    `plausible/pg/daily/axion-ia-plausible-pg-daily-${h ? horodatage(h) : H}-vps.dump.gz.enc`;
  const fabriquer = () => archive(cle(), "printf 'PGDMP faux dump'");
  beforeEach(() => {
    env.DRILL_PG_URL = "postgresql://drill:drill@localhost:5432/drill";
    // Les outils de la machine ne doivent jamais servir : leur version n'est pas celle du serveur.
    for (const o of ["pg_restore", "psql"]) executable(o, "#!/bin/bash\nexit 97\n");
    executable(
      "docker",
      `#!/bin/bash
echo "$*" >> "$FAUX_R2/docker"
for a; do case "$a" in *:/w:ro) w="\${a%:/w:ro}" ;; esac; done
case "$*" in
  *"pg_restore --list"*) grep -q '^PGDMP' "$w/base.dump" ;;
  *pg_restore*) printf '%b' "$FAUX_PG_SQL"; exit "\${FAUX_PG_COUPE:-0}" ;;
  *"-f /w/base.sql"*) [ -z "$FAUX_PG_ERREUR" ] || { printf '%b' "$FAUX_PG_ERREUR" >&2; exit 3; } ;;
  *"SELECT count"*) echo "\${FAUX_PG_LIGNES-4}" ;;
esac
`,
    );
  });

  casCommuns(SCRIPT, cle, fabriquer);

  it("dump sain : succès et nombre de sites", () => {
    fabriquer();
    const r = lancer(SCRIPT);
    expect(r.code).toBe(0);
    expect(r.resultat).toContain("lignes=4");
  });
  it("aucun site : échec « copie_vide » ; table absente : échec", () => {
    fabriquer();
    expect(lancer(SCRIPT, { FAUX_PG_LIGNES: "0" }).resultat).toContain("motif=copie_vide");
    expect(lancer(SCRIPT, { FAUX_PG_LIGNES: "" }).code).toBe(1);
  });
  it("dump coupé, que seule la relecture complète révèle : échec « copie_illisible »", () => {
    fabriquer();
    const r = lancer(SCRIPT, { FAUX_PG_COUPE: "1" });
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=copie_illisible");
  });

  const objet = (nom: string, type: string, donnees = "") =>
    `--\\n-- ${donnees}Name: ${nom}; Type: ${type}; Schema: public; Owner: -\\n--\\n`;
  const erreur = (ligne: number, code: string) => `psql:/w/base.sql:${ligne}: ERROR:  ${code}\\n`;
  it.each([
    // L'échec du 2026-12-28 : `SET transaction_timeout`, avant tout objet.
    ["SET x = 0;\\n", erreur(1, "42704"), "code SQL 42704, réglages de session en tête du dump"],
    [
      objet("users", "TABLE") + objet("sites", "TABLE DATA", "Data for "),
      erreur(7, "23505"),
      "code SQL 23505, TABLE DATA sites",
    ],
    [
      objet("goals goals_site_id_fkey", "FK CONSTRAINT"),
      erreur(4, "23503"),
      "code SQL 23503, FK CONSTRAINT goals",
    ],
    // Un nom inconnu du schéma public, ou une ligne de données qui imite un en-tête : jamais recopiés.
    [objet(MARQUE, "TABLE"), erreur(4, "42P07"), "code SQL 42P07, TABLE (nom hors liste)"],
    [
      objet(`${MARQUE} x`, ENTRE_PARENTHESES.toUpperCase()),
      erreur(4, "22P02"),
      "code SQL 22P02, type hors liste (nom hors liste)",
    ],
    ["", `ERROR:  valeur ${MARQUE}\\nDETAIL:  Key (email)=(${MARQUE})\\n`, "sans code SQL"],
  ])("erreur SQL : le code et l'objet, jamais le message (%#)", (sql, stderr, attendu) => {
    fabriquer();
    const r = lancer(SCRIPT, { FAUX_PG_SQL: sql, FAUX_PG_ERREUR: stderr });
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=restauration_en_erreur");
    expect(r.sortie).toContain(`❌ Restauration refusée : ${attendu}\n`);
    expect(r.sortie).not.toContain(ENTRE_PARENTHESES.toUpperCase());
  });

  it("outils pris dans l'image Postgres de Plausible ; psql muet et arrêté à la première erreur", () => {
    fabriquer();
    expect(lancer(SCRIPT).code).toBe(0);
    const compose = readFileSync(path.join(RACINE, "infra/plausible/docker-compose.yml"), "utf8");
    const image = compose.match(/image: (postgres:\S+)/)![1]!;
    const appels = readFileSync(path.join(bac, "r2/docker"), "utf8").trim().split("\n");
    for (const a of appels) expect(a).toContain(`/${image} `);
    const chargement = appels.find((a) => a.includes("-f /w/base.sql"));
    expect(chargement).toContain("VERBOSITY=sqlstate");
    expect(chargement).toContain("ON_ERROR_STOP=1");
  });
  it("refuse toute base qui n'est pas locale", () => {
    fabriquer();
    const r = lancer(SCRIPT, { DRILL_PG_URL: "postgresql://u:p@db.exemple.com:5432/localhost" });
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=base_non_jetable");
  });
});

describe("Plausible ClickHouse", { timeout: DELAI }, () => {
  const SCRIPT = "restore-plausible-clickhouse-test-r2.sh";
  const H = horodatage();
  const cle = (h?: number) =>
    `plausible/ch/daily/axion-ia-plausible-ch-daily-${h ? horodatage(h) : H}-vps.sql.gz.enc`;
  /** Même disposition que `backup-plausible.sh`. */
  const fabriquer = (sans?: string, lignes?: string) => {
    const d = path.join(bac, "ch");
    mkdirSync(d, { recursive: true });
    const tables = ["events_v2", "lieux_dict", "sessions_v2"];
    writeFileSync(path.join(d, "ch_tables.txt"), tables.join("\n") + "\n");
    writeFileSync(
      path.join(d, "ch_schema.sql"),
      tables
        .map(
          (t) =>
            `CREATE ${t.endsWith("dict") ? "DICTIONARY" : "TABLE"} plausible_events_db.${t}\n(\n    a Int8\n)\nSOURCE(CLICKHOUSE(USER 'default' PASSWORD '[HIDDEN]'))\n;\n`,
        )
        .join(""),
    );
    for (const t of tables)
      writeFileSync(path.join(d, `ch_${t}.native.b64`), Buffer.from("natif").toString("base64"));
    if (lignes) writeFileSync(path.join(d, "ch_lignes.tsv"), lignes);
    if (sans) rmSync(path.join(d, sans));
    archive(cle(), `tar -C "${d}" -cf - $(ls "${d}")`);
  };
  beforeEach(() => {
    executable(
      "docker",
      `#!/bin/bash
echo "$*" >> "$FAUX_R2/docker"
case "$*" in
  *system.tables*) echo "\${FAUX_CH_VIDES-1}" ;;
  *"SELECT count()"*) echo "\${FAUX_CH_LIGNES-9}" ;;
  *"max(timestamp)"*) echo $((\$(date +%s) - \${FAUX_CH_EVENEMENT-3} * 3600)) ;;
  *"max(start)"*) echo $((\$(date +%s) - \${FAUX_CH_SESSION-3} * 3600)) ;;
  *"errorCodeToName(516)"*) echo AUTHENTICATION_FAILED ;;
  *"sum(sign)"*) echo 7 ;;
  *INSERT*) cat >/dev/null; if [ -n "$FAUX_CH_ERREUR" ]; then printf '%b' "$FAUX_CH_ERREUR" >&2; exit 1; fi ;;
  *--multiquery*)
    cat >> "$FAUX_R2/ordres"
    if [ -n "$FAUX_CH_SCHEMA" ]; then printf '%b' "$FAUX_CH_SCHEMA" >&2; exit 1; fi ;;
esac
`,
    );
  });

  casCommuns(SCRIPT, cle, () => fabriquer());

  it("export sain : succès ; le dictionnaire est créé mais jamais rempli ; conteneur sans réseau, retiré", () => {
    fabriquer();
    const r = lancer(SCRIPT);
    expect(r.code).toBe(0);
    expect(r.resultat).toContain("lignes=18");
    const appels = readFileSync(path.join(bac, "r2/docker"), "utf8");
    expect(appels.match(/INSERT INTO/g)).toHaveLength(2);
    expect(appels).not.toMatch(/INSERT INTO.*lieux_dict/);
    expect(appels).toMatch(/^run .*--network none/m);
    expect(appels).toMatch(/^rm -f /m);
  });
  it("aucun événement : échec « copie_vide »", () => {
    fabriquer();
    const r = lancer(SCRIPT, { FAUX_CH_LIGNES: "0" });
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=copie_vide");
  });
  // La copie a 2 h : un export interrompu garde ses vieilles lignes et perd les récentes.
  it.each([
    ["événement", { FAUX_CH_EVENEMENT: "80" }],
    ["session", { FAUX_CH_SESSION: "80" }],
  ])("dernier %s à plus de 72 h de la copie : échec « donnees_anciennes »", (_, plus) => {
    fabriquer();
    const r = lancer(SCRIPT, plus);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=donnees_anciennes");
  });
  it("l'écart se compte depuis la COPIE, pas depuis maintenant ; les tables vides sont comptées", () => {
    fabriquer();
    const r = lancer(SCRIPT, { FAUX_CH_EVENEMENT: "73" });
    expect(r.code).toBe(0);
    expect(r.sortie).toContain("1 table(s) vide(s)");
  });
  it.each([
    [
      `\\nReceived exception from server (version 24.12.1):\\nCode: 516. DB::Exception: ${MARQUE}: (${ENTRE_PARENTHESES})\\n`,
      "code ClickHouse 516 (AUTHENTICATION_FAILED)",
    ],
    // Un second « Code: » viendrait d'une donnée citée ; un nom non rendu par le serveur reste inconnu.
    [
      `Error on processing query: Code: 27. DB::Exception: before: '${MARQUE}\\nCode: 1234. DB::x'\\n`,
      "code ClickHouse 27 (nom inconnu)",
    ],
    [`${MARQUE} Code: 516. DB::\\n`, "sans code ClickHouse"],
  ])("données refusées : table et code, jamais le message (%#)", (stderr, attendu) => {
    fabriquer();
    const r = lancer(SCRIPT, { FAUX_CH_ERREUR: stderr });
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=restauration_en_erreur");
    expect(r.sortie).toContain(`❌ Données refusées, TABLE events_v2 : ${attendu}\n`);
    expect(r.sortie).not.toContain("1234");
  });
  it("objet non recréé : son type et le code ; un nom hors du schéma public n'est pas affiché", () => {
    fabriquer();
    const erreur = { FAUX_CH_SCHEMA: `Code: 516. DB::Exception: ${MARQUE}\\n` };
    expect(lancer(SCRIPT, erreur).sortie).toContain(
      "3 objet(s) non recréé(s) ; premier : TABLE events_v2 : code ClickHouse 516",
    );
    const r = bash(
      `source "${LIB}"; source "${path.join(RACINE, "scripts/restore-drill-lib.sh")}"
       objet_public DICTIONARY lieux_dict; objet_public "${MARQUE}" events_v2; objet_public "" ""; objet_public TABLE "events events_v2"`,
    ).toString();
    expect(r.trim().split("\n")).toEqual([
      "DICTIONARY (nom hors liste)",
      "type hors liste events_v2",
      "type hors liste (nom hors liste)",
      "TABLE (nom hors liste)",
    ]);
  });
  // La cause de l'échec du 2026-12-28 : ClickHouse exporte `PASSWORD '[HIDDEN]'`.
  it("mot de passe masqué d'un dictionnaire : remplacé par celui du serveur jetable, et là seulement", () => {
    fabriquer();
    const r = lancer(SCRIPT);
    expect(r.code).toBe(0);
    const appels = readFileSync(path.join(bac, "r2/docker"), "utf8");
    const mdp = appels.match(/^run .*CLICKHOUSE_PASSWORD=([0-9a-f]{32}) /m)![1]!;
    expect(r.sortie).not.toContain(mdp);
    const ordres = readFileSync(path.join(bac, "r2/ordres"), "utf8");
    expect(ordres.match(new RegExp(`PASSWORD '${mdp}'`, "g"))).toHaveLength(1);
    expect(ordres.split("CREATE DICTIONARY")[1]).toContain(mdp);
    expect(ordres.match(/PASSWORD '\[HIDDEN\]'/g)).toHaveLength(2);
  });
  it("lignes attendues : au moins autant relues, sinon échec « lignes_manquantes »", () => {
    // 9 lignes relues (7 en somme de signes) ; du trafic a pu en ajouter pendant la sauvegarde.
    fabriquer(undefined, "events_v2\tMergeTree\t8\nsessions_v2\tVersionedCollapsingMergeTree\t7\n");
    const bon = lancer(SCRIPT);
    expect(bon.code).toBe(0);
    expect(bon.sortie).toContain("2 table(s) au complet");
    // Sans cela, une fusion ou un regroupement changerait les comptes après coup.
    const appels = readFileSync(path.join(bac, "r2/docker"), "utf8");
    expect(appels.indexOf("SYSTEM STOP MERGES")).toBeGreaterThan(0);
    expect(appels.indexOf("SYSTEM STOP MERGES")).toBeLessThan(appels.indexOf("INSERT INTO"));
    expect(appels).toMatch(/--optimize_on_insert 0 .*INSERT INTO/);

    fabriquer(undefined, "events_v2\tMergeTree\t10\nsessions_v2\tMergeTree\t9\n");
    const court = lancer(SCRIPT);
    expect(court.code).toBe(1);
    expect(court.resultat).toContain("motif=lignes_manquantes");
    expect(court.sortie).toContain("TABLE events_v2 : 9 ligne(s) relue(s), 10 attendue(s)");
    // Le seul faux échec possible est dit, avec le geste à faire.
    expect(court.sortie).toContain("suppression pendant la sauvegarde");
    expect(court.sortie).toContain("refaire une sauvegarde");
  });
  it("ancienne copie, sans liste des lignes attendues : lisible, et c'est dit", () => {
    fabriquer();
    const r = lancer(SCRIPT);
    expect(r.code).toBe(0);
    expect(r.sortie).toContain("copie sans nombre de lignes attendu");
  });
  // Une table peut être vide dans la copie alors que tout le reste est bon : sans compte, rien ne le dit.
  it.each([
    ["compte inconnu", "events_v2\tMergeTree\t9\nsessions_v2\tMergeTree\tinconnu\n", 1],
    ["compte vide", "events_v2\tMergeTree\t9\nsessions_v2\tMergeTree\t\n", 1],
    ["moteur et compte inconnus", "events_v2\t\tinconnu\nsessions_v2\t\tinconnu\n", 2],
    ["table absente de la liste", "events_v2\tMergeTree\t9\n", 1],
  ])("%s : échec dès qu'une table n'a pas pu être vérifiée", (_, lignes, manquantes) => {
    fabriquer(undefined, lignes);
    const r = lancer(SCRIPT);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=lignes_inconnues");
    expect(r.sortie).toContain(`${manquantes} table(s) sans nombre de lignes attendu`);
  });
  it("liste de zéro octet : échec, ce n'est pas une ancienne copie", () => {
    fabriquer(undefined, "\n");
    writeFileSync(path.join(bac, "ch/ch_lignes.tsv"), "");
    archive(cle(), `tar -C "${bac}/ch" -cf - $(ls "${bac}/ch")`);
    expect(lancer(SCRIPT).resultat).toContain("motif=lignes_inconnues");
  });
  it("perte prouvée et compte inconnu à la fois : la perte est dite en premier", () => {
    fabriquer(undefined, "events_v2\t\tinconnu\nsessions_v2\tMergeTree\t10\n");
    expect(lancer(SCRIPT).resultat).toContain("motif=lignes_manquantes");
  });
  it("liste abîmée : échec, sans recopier son contenu", () => {
    fabriquer(undefined, `${MARQUE}; DROP\tMergeTree\t1\n`);
    expect(lancer(SCRIPT).resultat).toContain("motif=copie_incomplete");
  });
  it.each(["ch_schema.sql", "ch_events_v2.native.b64"])("%s manquant : échec", (f) => {
    fabriquer(f);
    const r = lancer(SCRIPT);
    expect(r.code).toBe(1);
    expect(r.resultat).toContain("motif=copie_incomplete");
  });
  it("même version de ClickHouse que Plausible en service", () => {
    const compose = readFileSync(
      path.join(RACINE, "docker/monitoring/docker-compose.monitoring.yml"),
      "utf8",
    );
    const image = compose.match(/image: (clickhouse\/clickhouse-server:\S+)/)![1]!;
    expect(readFileSync(path.join(RACINE, "scripts", SCRIPT), "utf8")).toContain(image);
  });
});

describe("sauvegarde de Plausible : lignes attendues", { timeout: DELAI }, () => {
  const MOTEURS =
    "events_v2\\tMergeTree\\nlieux_dict\\tDictionary\\nsessions_v2\\tVersionedCollapsingMergeTree\\nschema_migrations\\tTinyLog\\n";
  const SCRIPTS = path.join(RACINE, "scripts");
  const sauvegarder = (plus: Partial<NodeJS.ProcessEnv> = {}, dossier = SCRIPTS) => {
    executable(
      "docker",
      `#!/bin/bash
echo "$*" >> "$FAUX_R2/docker"
case "$*" in
  *pg_dump*) echo PGDMP ;;
  *"SHOW TABLES"*) printf 'events_v2\\nlieux_dict\\nsessions_v2\\nschema_migrations\\n' ;;
  *system.tables*) printf "\${FAUX_MOTEURS-${MOTEURS}}" ;;
  *"SHOW CREATE"*) echo "CREATE TABLE x" ;;
  # Une suppression arrive pendant chacun des FAUX_SUPPRESSIONS premiers exports d'events_v2.
  *system.mutations*"'events_v2'"*)
    n=$(grep -c "SELECT \\* FROM plausible_events_db.events_v2 " "$FAUX_R2/docker")
    m=\${FAUX_SUPPRESSIONS:-0}; echo "mutation_$((n < m ? n : m)).txt:1:0" ;;
  *system.mutations*) echo "\${FAUX_MUTATIONS-}" ;;
  *"SELECT * FROM plausible_events_db.\${FAUX_TUE:-rien} "*) echo debut; exit 1 ;;
  *"SELECT *"*) echo natif ;;
  *"SELECT count()"*|*"sum(sign)"*) [ -z "$FAUX_COMPTE_REFUSE" ] || exit 1; echo 12 ;;
esac
`,
    );
    executable(
      "aws",
      `#!/bin/bash\ncase "$*" in *"s3 cp "*/plausible-*|*"s3 cp "*axion-ia-plausible-ch*) cp "$5" "$FAUX_R2/ch.enc" ;; esac\n`,
    );
    executable("curl", `#!/bin/bash\nprintf '%s\\n' "$*" >> "$FAUX_R2/curl"\n`);
    for (const f of ["docker", "curl"]) rmSync(path.join(bac, "r2", f), { force: true });
    const r = spawnSync("bash", [path.join(dossier, "backup-plausible.sh")], {
      env: {
        ...env,
        HOSTNAME_TAG: "vps",
        PLAUSIBLE_CH_PAUSE_S: "0",
        TELEGRAM_BOT_TOKEN: "jeton",
        TELEGRAM_CHAT_ID: "1",
        BACKUP_REPORT_URL: "https://site.invalid",
        BACKUP_INGEST_SECRET: "cle",
        ...plus,
      },
      encoding: "utf8",
    });
    expect(r.status, r.stderr).toBe(0);
    const d = mkdtempSync(path.join(bac, "relue-"));
    bash(`source "${LIB}"; decrypt_aes < "$FAUX_R2/ch.enc" | gzip -dc | tar -C "${d}" -xf -`);
    const envois = readFileSync(path.join(bac, "r2/curl"), "utf8").split("\n");
    return {
      sortie: r.stdout + r.stderr,
      telegram: envois.filter((l) => l.includes("api.telegram.org")),
      fichiers: readdirSync(d).sort(),
      lignes: readFileSync(path.join(d, "ch_lignes.tsv"), "utf8"),
      envoi: envois.find((l) => l.includes('"component":"plausible_clickhouse"'))!,
      appels: readFileSync(path.join(bac, "r2/docker"), "utf8"),
    };
  };

  it("une ligne par vraie table, comptée AVANT l'export ; aucun dictionnaire", () => {
    const r = sauvegarder();
    expect(r.lignes).toBe(
      "events_v2\tMergeTree\t12\nsessions_v2\tVersionedCollapsingMergeTree\t12\nschema_migrations\tTinyLog\t12\n",
    );
    expect(r.fichiers).toEqual([
      "ch_events_v2.native.b64",
      "ch_lieux_dict.native.b64",
      "ch_lignes.tsv",
      "ch_schema.sql",
      "ch_schema_migrations.native.b64",
      "ch_sessions_v2.native.b64",
      "ch_tables.txt",
    ]);
    expect(r.appels.indexOf("SELECT count() FROM plausible_events_db.events_v2")).toBeLessThan(
      r.appels.indexOf("SELECT * FROM plausible_events_db.events_v2"),
    );
    expect(r.envoi).toContain('"status":"success"');
    expect(r.telegram).toHaveLength(1);
    expect(r.telegram[0]).toContain("Plausible OK daily");
  });
  it("export d'une table interrompu : la copie part, mais ne passe plus pour une réussite", () => {
    const r = sauvegarder({ FAUX_TUE: "events_v2" });
    expect(r.envoi).toContain('"status":"warning"');
    expect(r.envoi).toContain("export_incomplet_1_table");
    // Telegram dit la même chose que la console.
    expect(r.telegram).toHaveLength(1);
    expect(r.telegram[0]).toContain("copie ClickHouse partielle, 1 table(s) mal exportée(s)");
    expect(r.telegram[0]).not.toMatch(/OK|🟢/u);
    expect(r.sortie).not.toContain("✅ Backup Plausible terminé");
    // Un dictionnaire se remplit tout seul : son export n'est pas une perte.
    const dictionnaire = sauvegarder({ FAUX_TUE: "lieux_dict" });
    expect(dictionnaire.envoi).toContain('"status":"success"');
    expect(dictionnaire.telegram[0]).toContain("Plausible OK daily");
  });
  it("compte ou moteur illisible : « inconnu », jamais zéro ni une sauvegarde perdue", () => {
    const r = sauvegarder({ FAUX_COMPTE_REFUSE: "1" });
    expect(r.lignes).toContain("events_v2\tMergeTree\tinconnu\n");
    // Le test de restauration refusera cette copie : autant le dire tout de suite.
    expect(r.envoi).toContain('"status":"warning"');
    expect(r.envoi).toContain("lignes_non_comptees_3_table");
    expect(r.telegram).toHaveLength(1);
    expect(r.telegram[0]).toContain("3 table(s) sans nombre de lignes");
    expect(r.telegram[0]).not.toMatch(/OK|🟢/u);
    expect(sauvegarder({ FAUX_MOTEURS: "" }).lignes).toContain("events_v2\t\tinconnu\n");
  });
  // Les deux fichiers sont téléchargés séparément : juste après une fusion, le cache de GitHub peut
  // servir l'ancienne bibliothèque avec le nouveau script.
  it("ancienne bibliothèque sans la fonction de compte : la copie part entière, et le manque est dit", () => {
    const dossier = path.join(bac, "anciens");
    mkdirSync(dossier);
    const lib = readFileSync(LIB, "utf8");
    const ancienne = lib.replace(/^requete_compte_clickhouse\(\) \{[\s\S]*?^\}\n/m, "");
    expect(ancienne).not.toBe(lib);
    writeFileSync(path.join(dossier, "backup-lib.sh"), ancienne);
    writeFileSync(
      path.join(dossier, "backup-plausible.sh"),
      readFileSync(path.join(SCRIPTS, "backup-plausible.sh")),
    );
    const r = sauvegarder({}, dossier);
    expect(r.fichiers.filter((f) => f.endsWith(".native.b64"))).toHaveLength(4);
    expect(r.lignes.match(/\tinconnu$/gm)).toHaveLength(3);
    expect(r.envoi).toContain('"status":"warning"');
    expect(r.envoi).toContain("bibliotheque_ancienne");
    expect(r.telegram).toHaveLength(1);
    expect(r.telegram[0]).toContain("bibliothèque de sauvegarde ancienne");
    expect(r.telegram[0]).not.toMatch(/OK|🟢/u);
  });

  const exports = (appels: string) =>
    appels.match(/SELECT \* FROM plausible_events_db\.events_v2 /g)!.length;
  it("suppression pendant l'export : la table est recomptée et réexportée, une seule ligne par table", () => {
    const r = sauvegarder({ FAUX_SUPPRESSIONS: "1" });
    expect(exports(r.appels)).toBe(2);
    expect(r.appels.match(/SELECT count\(\) FROM plausible_events_db\.events_v2/g)).toHaveLength(2);
    expect(r.lignes.match(/^events_v2\t/gm)).toHaveLength(1);
    expect(r.envoi).toContain('"status":"success"');
  });
  it("suppressions sans fin : trois passages au plus, et l'attente la plus récente est gardée", () => {
    const r = sauvegarder({ FAUX_SUPPRESSIONS: "99" });
    expect(exports(r.appels)).toBe(3);
    expect(r.lignes).toContain("events_v2\tMergeTree\t12\n");
  });
  it("aucune suppression, ou suppression ancienne et immobile : un seul export", () => {
    expect(exports(sauvegarder().appels)).toBe(1);
    const r = sauvegarder({ FAUX_MUTATIONS: "mutation_9.txt:0:4" });
    expect(r.appels.match(/SELECT \* FROM/g)).toHaveLength(4);
  });

  it.each([
    ["MergeTree", "SELECT count() FROM b.t"],
    ["TinyLog", "SELECT count() FROM b.t"],
    ["SummingMergeTree", "SELECT count() FROM b.t FINAL"],
    ["CollapsingMergeTree", "SELECT sum(sign) FROM b.t"],
    ["ReplicatedVersionedCollapsingMergeTree", "SELECT sum(sign) FROM b.t"],
    ["ReplicatedMergeTree", "SELECT count() FROM b.t"],
    ["Dictionary", ""],
    ["MaterializedView", ""],
  ])("compte insensible aux fusions : %s", (moteur, requete) => {
    const r = bash(`source "${LIB}"; requete_compte_clickhouse ${moteur} b.t`).toString().trim();
    expect(r).toBe(requete);
  });
});

describe("compte rendu vers la console", { timeout: DELAI }, () => {
  const rendre = (commande: string, plus: Partial<NodeJS.ProcessEnv> = {}, limite = "20") => {
    executable(
      "curl",
      `#!/bin/bash\nprintf '%s\\n' "$*" >> "$FAUX_R2/curl"\nexit "\${FAUX_CURL:-0}"\n`,
    );
    const r = spawnSync(
      "bash",
      [
        path.join(RACINE, "scripts/ci/drill-compte-rendu.sh"),
        ...["plausible_pg", "PLAUSIBLE-PG-DRILL", "latest-daily", limite],
        ...["bash", "-c", commande],
      ],
      {
        env: {
          ...env,
          BACKUP_REPORT_URL: "https://site.invalid",
          BACKUP_INGEST_SECRET: "cle",
          ...plus,
        },
        encoding: "utf8",
      },
    );
    const f = path.join(bac, "r2/curl");
    return {
      code: r.status,
      sortie: r.stdout + r.stderr,
      envoi: existsSync(f) ? readFileSync(f, "utf8") : "",
    };
  };

  it("succès : envoie « passed » avec le nombre vérifié, sur l'adresse lue par la console", () => {
    const r = rendre('echo lignes=7 >> "$DRILL_RESULTAT"');
    expect(r.code).toBe(0);
    expect(r.envoi).toContain("https://site.invalid/api/internal/backups/drills");
    expect(r.envoi).toContain('"component":"plausible_pg","status":"passed"');
    expect(r.envoi).toContain('"verifiedRows":7');
  });
  it("échec : envoie « failed » avec le motif et garde le code d'échec", () => {
    const r = rendre('echo motif=copie_absente >> "$DRILL_RESULTAT"; exit 1');
    expect(r.code).toBe(1);
    expect(r.envoi).toContain('"status":"failed"');
    expect(r.envoi).toContain("copie_absente");
  });
  it("délai dépassé : compte rendu d'échec quand même", () => {
    const r = rendre("sleep 30", {}, "1");
    expect(r.code).toBe(124);
    expect(r.envoi).toContain("delai_depasse");
  });
  it.each(["refs/heads/feat/essai", "refs/tags/main", "refs/pull/1/merge", ""])(
    "lancé depuis « %s » : rien n'est envoyé à la console, et un avertissement le dit",
    (ref) => {
      for (const commande of ["true", "exit 1"]) {
        const r = rendre(commande, { GITHUB_REF: ref });
        expect(r.envoi).toBe("");
        expect(r.sortie).toContain("::warning::");
      }
    },
  );
  it.each(["postgres", "secrets", "docuseal"])(
    "%s (compte rendu sans enveloppe) : envoyé depuis main ou le serveur, jamais depuis une branche",
    (composant) => {
      executable("curl", `#!/bin/bash\nprintf '%s\\n' "$*" >> "$FAUX_R2/curl"\n`);
      const envoyer = (contexte: string) => {
        rmSync(path.join(bac, "r2/curl"), { force: true });
        bash(
          `export COMPONENT=${composant} BACKUP_REPORT_URL=https://site.invalid BACKUP_INGEST_SECRET=cle ${contexte}
           source "${LIB}"; report_restore_drill passed null 1 r2 latest-daily`,
        );
        return existsSync(path.join(bac, "r2/curl"));
      };
      expect(envoyer("")).toBe(true);
      expect(envoyer("GITHUB_REF=refs/heads/feat/essai")).toBe(false);
      expect(envoyer("GITHUB_ACTIONS= GITHUB_REF=")).toBe(true);
    },
  );
  it("compte rendu refusé par le site : un avertissement le dit", () => {
    expect(rendre("true", { FAUX_CURL: "22" }).sortie).toContain("::warning::");
    expect(rendre("true", { BACKUP_INGEST_SECRET: "" }).sortie).toContain("::warning::");
  });
});

describe("workflow restore-drill-monthly.yml", () => {
  const wf = readFileSync(path.join(RACINE, ".github/workflows/restore-drill-monthly.yml"), "utf8");
  /** Le texte d'un job, sans ses commentaires. */
  const job = (id: string) => {
    const corps = wf.split(new RegExp(`^  ${id}:$`, "m"))[1]?.split(/^  [a-z-]+:$/m)[0];
    expect(corps, `job ${id} introuvable`).toBeTruthy();
    return corps!.replace(/^\s*#.*$/gm, "");
  };
  const JOBS: Record<string, [string, string]> = {
    postgres: ["restore-postgres", ""],
    secrets: ["secrets-restore", ""],
    docuseal: ["restore-docuseal", ""],
    "plausible-postgres": ["restore-plausible-postgres", "plausible_pg"],
    "plausible-clickhouse": ["restore-plausible-clickhouse", "plausible_clickhouse"],
    "fichiers-deposes": ["restore-fichiers-deposes", "files_utilisateurs"],
    "pieces-legales": ["restore-pieces-legales", "files_documents"],
  };

  it("le paramètre propose chaque test, et « tous » par défaut (bouton de la console)", () => {
    const p = wf.split(/^      test:$/m)[1]!.split(/^permissions:/m)[0]!;
    expect(p).toMatch(/^ +default: tous$/m);
    expect([...p.matchAll(/^ +- (\S+)$/gm)].map((m) => m[1])).toEqual([
      "tous",
      ...Object.keys(JOBS),
    ]);
  });

  it.each(Object.entries(JOBS))(
    "%s : lançable seul, gardé, inscrit dans la notification",
    (nom, [id, composant]) => {
      const corps = job(id);
      expect(corps).toContain(
        `if: \${{ vars.MONTHLY_RESTORE_DRILL_ENABLED != 'false' && (!inputs.test || inputs.test == 'tous' || inputs.test == '${nom}') }}`,
      );
      expect(job("notify-failure")).toContain(`      - ${id}\n`);
      if (!composant) return;
      // La limite interne passe avant celle du job : sinon le run est annulé sans compte rendu.
      const appel = corps.match(
        /drill-compte-rendu\.sh (\S+) \S+ \S+ (\d+)\s+bash scripts\/(\S+)/,
      )!;
      expect(appel[1]).toBe(composant);
      expect(existsSync(path.join(RACINE, "scripts", appel[3]!))).toBe(true);
      expect(Number(appel[2])).toBeLessThan(Number(corps.match(/timeout-minutes: (\d+)/)![1]) * 60);
      const types = readFileSync(path.join(RACINE, "src/server/backups/types.ts"), "utf8");
      expect(types).toContain(`"${composant}"`);
    },
  );

  it("aucun job n'envoie son compte rendu sans passer par la fonction gardée", () => {
    expect(wf.replace(/^\s*#.*$/gm, "")).not.toContain("backups/drills");
  });

  it("aucun test en échec n'est toléré", () => {
    expect(wf).not.toContain("continue-on-error");
  });
});
