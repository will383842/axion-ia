/**
 * Tests ciblés en mode OMBRE : n'exécute AUCUN test et ne change aucun verdict.
 *
 *   lister   : écrit la liste des fichiers de test qui SERAIT lancée sur cette PR.
 *   comparer : après la suite complète du même run, signale les « ratés », c'est-à-dire
 *              les fichiers rouges absents de cette liste.
 *
 * Sort toujours en code 0 : une erreur donne « tout » (lister) ou « incomplet » (comparer).
 */
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { TOTAL } from "./couverture-morceaux.mjs";

const RACINE = process.cwd();
const SORTIE = "ombre";
const LISTE = path.join(SORTIE, "liste.json");
const COMPARAISON = path.join(SORTIE, "comparaison.json");

const SEUIL_FICHIERS = 60;
// Borne de la sélection : sous le délai de l'étape dans ci.yml (8 min).
const DELAI_S = Number(process.env.OMBRE_DELAI_S) || 360;
const CHEMINS_TOUT =
  /^(package\.json|pnpm-lock\.yaml|vitest\.(config|setup)\.ts|tsconfig|prisma\/|messages\/|\.github\/|src\/env\.ts|src\/lib\/(prisma|redis)\.ts|next\.config\.ts|tests\/(setup|helpers|fixtures|__mocks__)\/)/;
const FICHIER_DE_TEST = /\.(spec|test)\.[cm]?[jt]sx?$/;
const LIT_DES_FICHIERS = /\b(readFileSync|readdirSync|globSync)\b|["'](node:)?fs(\/promises)?["']/;

const relatif = (f) => path.relative(RACINE, f).split(path.sep).join("/");

function ecrire(fichier, contenu) {
  mkdirSync(SORTIE, { recursive: true });
  writeFileSync(fichier, `${JSON.stringify(contenu, null, 2)}\n`);
}

function resumer(lignes) {
  const texte = `${lignes.join("\n")}\n`;
  console.log(texte);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, texte);
}

const bloc = (titre, fichiers) => [
  `<details><summary>${titre} (${fichiers.length})</summary>`,
  "",
  ...fichiers.slice(0, 2000).map((f) => `- \`${f}\``),
  "",
  "</details>",
];

/** Le commit extrait est la fusion de la PR : `HEAD^1` est la base. */
function diffDeLaPr() {
  const sortie = execFileSync(
    "git",
    ["-c", "core.quotepath=off", "diff", "--no-renames", "--name-status", "-z", "HEAD^1", "HEAD"],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const champs = sortie.split("\0").filter(Boolean);
  const diff = [];
  for (let i = 0; i + 1 < champs.length; i += 2) {
    diff.push({ statut: champs[i], fichier: champs[i + 1] });
  }
  return diff;
}

function raisonsDeToutLancer(diff, base) {
  const raisons = [];
  if (diff.length === 0) raisons.push("diff vide");
  if (diff.length > SEUIL_FICHIERS) raisons.push(`plus de ${SEUIL_FICHIERS} fichiers`);
  if (base !== "main") raisons.push("base différente de main");
  const supprimes = diff.filter((d) => d.statut === "D" && FICHIER_DE_TEST.test(d.fichier));
  if (supprimes.length) raisons.push(`test supprimé : ${supprimes[0].fichier}`);
  const sensibles = diff.filter((d) => CHEMINS_TOUT.test(d.fichier));
  if (sensibles.length) raisons.push(`chemin sensible : ${sensibles[0].fichier}`);
  return raisons;
}

/** Les fichiers de test de la configuration Vitest (`include` / `exclude`). */
async function fichiersDeTest() {
  const { createVitest } = await import("vitest/node");
  const vitest = await createVitest("test", { watch: false });
  try {
    return (await vitest.globTestSpecs()).map((s) => path.resolve(s.moduleId));
  } finally {
    await vitest.close();
  }
}

const EXTENSIONS = ["", ".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx", ".json"];
const ALIAS = { "server-only": "vitest.server-only-stub.ts" };
const estUnFichier = (f) => statSync(f, { throwIfNoEntry: false })?.isFile() === true;

/** Un import local (relatif, `@/`, alias de vitest.config.ts) vers son fichier ; sinon `null`. */
function resoudre(specifieur, depuis) {
  const nom = specifieur.split("?")[0];
  let base;
  if (nom.startsWith("@/")) base = path.join(RACINE, "src", nom.slice(2));
  else if (Object.hasOwn(ALIAS, nom)) base = path.join(RACINE, ALIAS[nom]);
  else if (nom.startsWith(".")) base = path.resolve(path.dirname(depuis), nom);
  else return null;
  const candidats = [
    ...EXTENSIONS.map((e) => base + e),
    // `./x.js` écrit dans un fichier TypeScript désigne `./x.ts`.
    ...(/\.jsx?$/.test(base) ? [".ts", ".tsx"].map((e) => base.replace(/\.jsx?$/, e)) : []),
    ...EXTENSIONS.slice(1).map((e) => path.join(base, `index${e}`)),
  ];
  return candidats.find(estUnFichier) ?? null;
}

/**
 * Les imports d'un fichier, lus dans l'arbre syntaxique. La transpilation retire d'abord les
 * imports de types seuls. `preProcessFile` ne convient pas : il rate des imports dynamiques.
 * Un gabarit `./x/${nom}.ts` est rendu avec `*` à la place de la variable, comme le fait Vite.
 */
function importsDe(ts, fichier, code) {
  if (!/\.[cm]?[jt]sx?$/.test(fichier)) return [];
  const js = ts.transpileModule(code, {
    fileName: fichier,
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const trouves = [];
  const noter = (n) => {
    if (!n) return;
    if (ts.isStringLiteralLike(n)) trouves.push(n.text);
    else if (ts.isTemplateExpression(n)) {
      trouves.push(n.head.text + n.templateSpans.map((t) => `*${t.literal.text}`).join(""));
    }
  };
  const visiter = (n) => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) noter(n.moduleSpecifier);
    else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
      noter(n.arguments[0]);
    }
    ts.forEachChild(n, visiter);
  };
  visiter(ts.createSourceFile("m.js", js, ts.ScriptTarget.ESNext, false, ts.ScriptKind.JS));
  return trouves;
}

/** Les fichiers désignés par un import : un seul, ou tous ceux que couvre un gabarit. */
function cibles(specifieur, depuis) {
  if (!specifieur.includes("*")) return [resoudre(specifieur, depuis)].filter(Boolean);
  let motif;
  if (specifieur.startsWith("@/")) motif = path.join(RACINE, "src", specifieur.slice(2));
  else if (specifieur.startsWith(".")) motif = path.resolve(path.dirname(depuis), specifieur);
  else return [];
  const fixe = motif.slice(0, motif.indexOf("*"));
  const dossier = fixe.endsWith(path.sep) ? fixe : path.dirname(fixe);
  if (!existsSync(dossier)) return [];
  // Comme Vite : une variable ne traverse pas un `/`.
  const forme = new RegExp(
    `^${motif
      .split("*")
      .map((m) => m.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join("[^/\\\\]*")}$`,
  );
  return readdirSync(dossier, { recursive: true })
    .map((f) => path.join(dossier, f))
    .filter((f) => forme.test(f) && estUnFichier(f));
}

/**
 * UN seul graphe INVERSE (fichier -> fichiers qui l'importent) pour toute la suite : chaque
 * fichier est lu et ses imports résolus une seule fois. Même règle que `vitest related` :
 * un test est lié s'il est modifié, ou s'il atteint un fichier modifié par ses imports.
 */
async function selectionner(modifies) {
  const ts = (await import("typescript")).default;
  const tous = await fichiersDeTest();
  const tests = new Set(tous);
  const importeurs = new Map();
  const lecteurs = [];
  const vus = new Set(tous);
  const file = [...tous];
  for (let i = 0; i < file.length; i += 32) {
    // La lecture asynchrone rend la main entre deux lots : le délai peut se déclencher.
    await Promise.all(
      file.slice(i, i + 32).map(async (fichier) => {
        const code = await readFile(fichier, "utf8");
        if (tests.has(fichier) && LIT_DES_FICHIERS.test(code)) lecteurs.push(fichier);
        for (const cible of importsDe(ts, fichier, code).flatMap((i) => cibles(i, fichier))) {
          if (cible.includes(`${path.sep}node_modules${path.sep}`)) continue;
          if (!importeurs.has(cible)) importeurs.set(cible, []);
          importeurs.get(cible).push(fichier);
          if (!vus.has(cible)) {
            vus.add(cible);
            file.push(cible);
          }
        }
      }),
    );
  }
  const atteints = new Set(modifies);
  for (const fichier of atteints) {
    for (const parent of importeurs.get(fichier) ?? []) atteints.add(parent);
  }
  const lies = tous.filter((f) => atteints.has(f));
  const gardes = tous.filter((f) => relatif(f).startsWith("tests/unit/ci/"));
  const liste = [...new Set([...lies, ...gardes, ...lecteurs].map(relatif))].sort();
  return {
    liste,
    total: tous.length,
    lies: lies.length,
    gardes: gardes.length,
    lecteurs: lecteurs.length,
    fichiersAnalyses: file.length,
  };
}

function borner(promesse, secondes) {
  let minuteur;
  const delai = new Promise((_, rejeter) => {
    minuteur = setTimeout(
      () => rejeter(new Error(`délai dépassé (${secondes} s)`)),
      secondes * 1000,
    );
  });
  return Promise.race([promesse, delai]).finally(() => clearTimeout(minuteur));
}

async function lister() {
  const debut = Date.now();
  const resultat = { decision: "tout", raisons: ["diff non calculé"], modifies: 0, liste: null };
  ecrire(LISTE, resultat);
  try {
    // Diff et raisons d'abord, écrits AVANT la sélection : une coupure les laisse en trace.
    const diff = diffDeLaPr();
    const raisons = raisonsDeToutLancer(diff, process.env.BASE_REF);
    Object.assign(resultat, {
      modifies: diff.length,
      fichiersModifies: diff.map((d) => d.fichier),
      raisons: [...raisons, "sélection non terminée"],
    });
    ecrire(LISTE, resultat);
    console.log(`Diff : ${diff.length} fichier(s). Raisons de tout lancer : ${raisons.length}.`);
    const modifies = diff.map((d) => path.join(RACINE, d.fichier)).filter((f) => existsSync(f));
    try {
      // La liste ciblée est calculée même quand la décision est « tout » (à titre indicatif).
      Object.assign(resultat, await borner(selectionner(modifies), DELAI_S));
      resultat.decision = raisons.length ? "tout" : "ciblés";
      resultat.raisons = raisons;
    } catch (e) {
      resultat.raisons = [
        ...raisons,
        `liste incalculable : ${String(e?.message ?? e).slice(0, 500)}`,
      ];
    }
  } catch (e) {
    resultat.raisons = [`diff incalculable : ${String(e?.message ?? e).slice(0, 500)}`];
  }
  if (!resultat.liste) {
    console.log(`::warning::Ombre : ${resultat.raisons.at(-1).replace(/\s+/g, " ")}`);
  }
  resultat.secondes = Math.round((Date.now() - debut) / 1000);
  ecrire(LISTE, resultat);
  resumer([
    "## Tests ciblés (ombre, sans effet sur le verdict)",
    "",
    `- Décision : **${resultat.decision}**`,
    ...resultat.raisons.map((r) => `- Raison : ${r}`),
    `- Fichiers de la PR : ${resultat.modifies}`,
    `- Durée : ${resultat.secondes} s`,
    ...(resultat.liste
      ? [
          `- Liste ciblée : ${resultat.liste.length} fichiers de test sur ${resultat.total} (liés ${resultat.lies}, tests/unit/ci ${resultat.gardes}, lecteurs de fichiers ${resultat.lecteurs})`,
          `- Fichiers analysés : ${resultat.fichiersAnalyses}`,
          "",
          ...bloc("Liste ciblée", resultat.liste),
        ]
      : []),
  ]);
}

/**
 * Fichiers rouges d'un rapport `blob` de Vitest 2.1 (format `flatted`) :
 * `[version, files, errors, …]`, toute chaîne d'un objet étant l'indice d'une entrée.
 */
export function rougesDuBlob(texte) {
  const entrees = JSON.parse(texte);
  const lire = (v) => (typeof v === "string" ? entrees[Number(v)] : v);
  const racine = entrees[0];
  const fichiers = lire(racine[1]).map(lire);
  const rouge = (tache) =>
    lire(lire(tache.result)?.state) === "fail" ||
    (lire(tache.tasks) ?? []).some((t) => rouge(lire(t)));
  return {
    lus: fichiers.length,
    rouges: fichiers.filter(rouge).map((f) => lire(f.filepath)),
    erreursHorsTest: lire(racine[2]).length,
  };
}

function comparer(dossierBlobs) {
  const resultat = { etat: "incomplet", raisons: [] };
  try {
    const liste = JSON.parse(readFileSync(LISTE, "utf8"));
    const blobs = existsSync(dossierBlobs)
      ? readdirSync(dossierBlobs).filter((f) => f.endsWith(".json"))
      : [];
    const rouges = new Set();
    let lus = 0;
    let erreursHorsTest = 0;
    for (const b of blobs) {
      const r = rougesDuBlob(readFileSync(path.join(dossierBlobs, b), "utf8"));
      lus += r.lus;
      erreursHorsTest += r.erreursHorsTest;
      for (const f of r.rouges) rouges.add(relatif(f));
    }
    const ciblee = new Set(liste.liste ?? []);
    const horsListe = [...rouges].filter((f) => !ciblee.has(f)).sort();
    Object.assign(resultat, {
      decision: liste.decision,
      rapports: blobs.length,
      fichiersLus: lus,
      erreursHorsTest,
      rouges: [...rouges].sort(),
      horsListe: liste.liste ? horsListe : null,
      // En « tout », rien n'aurait été écarté : aucun raté possible.
      rates: liste.decision === "ciblés" ? horsListe : [],
    });
    if (blobs.length !== TOTAL) resultat.raisons.push(`${blobs.length} rapport(s) sur ${TOTAL}`);
    if (!liste.liste) resultat.raisons.push("liste ciblée absente");
    if (!resultat.raisons.length) resultat.etat = "complet";
  } catch (e) {
    resultat.raisons.push(`comparaison impossible : ${String(e?.message ?? e).slice(0, 500)}`);
  }
  ecrire(COMPARAISON, resultat);
  for (const f of resultat.rates ?? []) console.log(`::warning::Ombre : raté ${f}`);
  resumer([
    "## Tests ciblés (ombre) : comparaison avec la suite complète",
    "",
    `- Comparaison : **${resultat.etat}**`,
    ...resultat.raisons.map((r) => `- Raison : ${r}`),
    ...(resultat.rouges
      ? [
          `- Décision : ${resultat.decision}`,
          `- Fichiers lus : ${resultat.fichiersLus} ; rouges : ${resultat.rouges.length} ; erreurs hors test : ${resultat.erreursHorsTest}`,
          `- Ratés : **${resultat.rates.length}**`,
          ...bloc("Rouges hors de la liste ciblée", resultat.horsListe ?? []),
        ]
      : []),
  ]);
}

const [commande, argument] = process.argv.slice(2);
if (commande === "lister") await lister();
else if (commande === "comparer") comparer(argument ?? "rapports-blob");
// Le serveur Vite peut garder des poignées ouvertes.
process.exit(0);
