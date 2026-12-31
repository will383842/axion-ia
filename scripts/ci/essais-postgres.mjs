/**
 * Essais sur vrai Postgres que `ci.yml` ne joue pas (workflow `essais-postgres.yml`).
 *
 * La liste est CALCULÉE : tous les `tests/integration/**\/*.spec.ts`, moins ceux que `ci.yml`
 * désigne par `test:integration <chemin>`. Un essai neuf est pris sans rien éditer.
 *
 * Chaque fichier est joué seul, sur une base recopiée d'un modèle migré
 * (`ESSAIS_BASE_MODELE`) : les lignes laissées par l'un ne faussent pas le suivant.
 * Un fichier rouge, ou dont aucun essai n'a tourné, rend le run rouge et est nommé.
 *
 *   node scripts/ci/essais-postgres.mjs [--liste]
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** Chemins que `ci.yml` passe à `test:integration`, suites à la ligne (`\\`) comprises.
 * @param {string} yaml
 * @returns {string[]}
 */
export function filtresDeLaCi(yaml) {
  return yaml
    .split("\n")
    .filter((ligne) => !ligne.trim().startsWith("#"))
    .join("\n")
    .replaceAll(/\\\r?\n/g, " ")
    .split("\n")
    .flatMap((ligne) => {
      const debut = ligne.indexOf("test:integration ");
      if (debut < 0) return [];
      return ligne.slice(debut).match(/tests\/integration\/[^\s"']+/g) ?? [];
    });
}

/** Le filtre de Vitest est un morceau de chemin : on applique la même règle. */
export function fichiersHorsCi(fichiers, yaml) {
  const filtres = filtresDeLaCi(yaml);
  return fichiers.filter((f) => !filtres.some((filtre) => f.includes(filtre))).sort();
}

export function tousLesEssais(racine = process.cwd()) {
  return readdirSync(join(racine, "tests/integration"), { recursive: true })
    .map((p) => `tests/integration/${String(p).replaceAll("\\", "/")}`)
    .filter((p) => p.endsWith(".spec.ts"))
    .sort();
}

/**
 * Essais qui exigent un VRAI Redis (file BullMQ, verrous) : eux seuls reçoivent le Redis
 * jetable du job (`ESSAIS_REDIS_URL`). Tous les autres gardent `redis://stub.invalid:6379`.
 */
export const AVEC_REDIS = [
  "tests/integration/arret-campagnes/",
  "tests/integration/seo-pilotage/inspection-coupures.spec.ts",
  "tests/integration/signature-recette/",
  "tests/integration/contact-double-envoi-file.spec.ts",
  "tests/integration/equipe/reprise-information.spec.ts",
  "tests/integration/apporteurs/suite-accueil-postgres.spec.ts",
];

/** Variables qui désignent la base jetable d'un essai : sans elles, il s'ignore. */
export const VARIABLES_DE_BASE = [
  "APPEL_TEST_DATABASE_URL",
  "COMPTEUR_TEST_DATABASE_URL",
  "FUSION_TEST_DATABASE_URL",
  "INSPECTION_TEST_DATABASE_URL",
  "PROPOSITIONS_TEST_DATABASE_URL",
  "RECHERCHE_TEST_DATABASE_URL",
  "RELANCE_TEST_DATABASE_URL",
  "SEO_ENRICHIS_TEST_DATABASE_URL",
];

/** Essai qui exige une base à lui, reconnue à son nom (« bac ») : sinon il s'ignore. */
export const BASES_PROPRES = {
  "tests/integration/apporteurs/challenges-bac-a-sable-postgres.spec.ts": "axion_ia_bac",
};

const SANS_RESEAU = new URL("./sans-reseau.mjs", import.meta.url).href;

/** Seules bases que le script efface et recrée. */
const BASES_JETABLES = ["axion_ia_ci", ...Object.values(BASES_PROPRES)];

function baseDe(fichier, urlCommune) {
  const nom = BASES_PROPRES[fichier];
  if (!nom || !urlCommune) return urlCommune;
  const url = new URL(urlCommune);
  url.pathname = `/${nom}`;
  return url.toString();
}

export function environnementDe(fichier, env) {
  const redis = env.ESSAIS_REDIS_URL;
  const avecRedis = Boolean(redis) && AVEC_REDIS.some((p) => fichier.startsWith(p));
  const base = baseDe(fichier, env.DATABASE_URL);
  const sortie = { ...env, DATABASE_URL: base, DIRECT_URL: base };
  sortie.REDIS_URL = avecRedis ? redis : "redis://stub.invalid:6379";
  for (const nom of VARIABLES_DE_BASE) sortie[nom] = base;
  // Aucun service extérieur réel : ni envoi, ni résultat qui dépend d'un registre public.
  sortie.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ""} --import=${SANS_RESEAU}`.trim();
  // Base Redis distincte et vide : l'essai refuse de démarrer sinon, et la vide en partant.
  if (avecRedis) sortie.INSPECTION_TEST_REDIS_URL = `${redis.replace(/\/\d*$/, "")}/1`;
  // Le code de signature est scellé dans la file : clé tirée au hasard, pour cette recette SEULE
  // (d'autres essais vérifient le refus quand la clé manque).
  if (fichier.startsWith("tests/integration/signature-recette/")) {
    sortie.PII_ENCRYPTION_KEY = randomBytes(32).toString("hex");
  }
  return sortie;
}

/** `ignoré` = aucun essai n'a tourné : ce n'est pas un vert. */
export function verdict(code, rapport) {
  if (!rapport) return "rouge";
  const { numPassedTests: passes = 0, numFailedTests: echecs = 0 } = rapport;
  if (echecs > 0) return "rouge";
  if (code !== 0) return "rouge";
  return passes > 0 ? "vert" : "ignoré";
}

/**
 * Motif de refus, ou `null`. Les essais écrivent en base, et ce script leur fournit les variables qui
 * les autorisent : sans base jetable locale ET modèle, aucun essai ne doit partir.
 */
export function refusDeBase(fichier, env) {
  if (!env.ESSAIS_BASE_MODELE) return "ESSAIS_BASE_MODELE absente";
  if (!env.DATABASE_URL) return "DATABASE_URL absente";
  const url = new URL(baseDe(fichier, env.DATABASE_URL));
  const locale = ["localhost", "127.0.0.1"].includes(url.hostname) && !url.searchParams.has("host");
  if (!locale || !BASES_JETABLES.includes(url.pathname.slice(1))) {
    return "réservé aux bases jetables locales";
  }
  return null;
}

function remettreLaBase(fichier, env) {
  const refus = refusDeBase(fichier, env);
  if (refus) throw new Error(`Essais refusés : ${refus}.`);
  const modele = env.ESSAIS_BASE_MODELE;
  const url = new URL(baseDe(fichier, env.DATABASE_URL));
  const base = url.pathname.slice(1);
  const r = spawnSync(
    "psql",
    [
      ...["-h", url.hostname, "-p", url.port || "5432", "-U", url.username, "-d", "postgres"],
      ...["-v", "ON_ERROR_STOP=1", "-q"],
      ...["-c", `DROP DATABASE IF EXISTS "${base}" WITH (FORCE)`],
      ...["-c", `CREATE DATABASE "${base}" TEMPLATE "${modele}"`],
    ],
    { env: { ...env, PGPASSWORD: url.password }, encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`Base non remise à neuf : ${r.stderr}`);
}

function jouer(fichier, dossier, env) {
  const sortie = join(dossier, "rapport.json");
  rmSync(sortie, { force: true });
  const debut = Date.now();
  const r = spawnSync(
    "pnpm",
    [
      ...["exec", "vitest", "run", "--config", "vitest.integration.config.ts", fichier],
      ...["--reporter=default", "--reporter=json", `--outputFile.json=${sortie}`],
    ],
    { env: environnementDe(fichier, env), stdio: "inherit", timeout: 5 * 60_000 },
  );
  let rapport = null;
  try {
    rapport = JSON.parse(readFileSync(sortie, "utf8"));
  } catch {
    // Pas de rapport : plantage ou délai dépassé, compté rouge.
  }
  return {
    fichier,
    etat: verdict(r.status, rapport),
    secondes: Math.round((Date.now() - debut) / 100) / 10,
    passes: rapport?.numPassedTests ?? 0,
    echecs: rapport?.numFailedTests ?? 0,
    sautes: (rapport?.numPendingTests ?? 0) + (rapport?.numTodoTests ?? 0),
  };
}

export function resumer(resultats) {
  const mauvais = resultats.filter((r) => r.etat !== "vert");
  const lignes = [
    "## Essais sur vrai Postgres",
    "",
    `${resultats.length} fichiers, ${resultats.length - mauvais.length} verts, ${mauvais.length} en défaut.`,
    "",
    ...mauvais.map((r) => `- **${r.etat.toUpperCase()}** \`${r.fichier}\``),
    "",
    "| Fichier | Résultat | Durée (s) | Passés | Échecs | Sautés |",
    "| --- | --- | ---: | ---: | ---: | ---: |",
    ...resultats.map(
      (r) =>
        `| ${r.fichier} | ${r.etat} | ${r.secondes} | ${r.passes} | ${r.echecs} | ${r.sautes} |`,
    ),
  ];
  return `${lignes.join("\n")}\n`;
}

function principal() {
  const yaml = readFileSync(".github/workflows/ci.yml", "utf8");
  const fichiers = fichiersHorsCi(tousLesEssais(), yaml);
  if (fichiers.length === 0) {
    console.error("::error::Liste vide : aucun essai à jouer, le calcul est faux.");
    process.exit(1);
  }
  if (process.argv.includes("--liste")) {
    console.log(fichiers.join("\n"));
    return;
  }
  const dossier = mkdtempSync(join(tmpdir(), "essais-postgres-"));
  const resultats = [];
  for (const fichier of fichiers) {
    remettreLaBase(fichier, process.env);
    const r = jouer(fichier, dossier, process.env);
    resultats.push(r);
    console.log(`[essais-postgres] ${r.etat} ${r.secondes}s ${r.fichier}`);
    if (r.etat !== "vert") console.log(`::error file=${r.fichier}::Essai ${r.etat} : ${r.fichier}`);
  }
  const resume = resumer(resultats);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, resume);
  console.log(resume);
  process.exit(resultats.every((r) => r.etat === "vert") ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  principal();
}
