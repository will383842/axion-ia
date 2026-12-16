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
  writeFileSync,
} from "node:fs";
import path from "node:path";

const RACINE = process.cwd();
const SORTIE = "ombre";
const LISTE = path.join(SORTIE, "liste.json");
const COMPARAISON = path.join(SORTIE, "comparaison.json");

const SEUIL_FICHIERS = 60;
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

/** La sélection de `vitest related`, sans exécuter les tests (`listFiles`). */
async function selectionner(modifies) {
  const { createVitest } = await import("vitest/node");
  const vitest = await createVitest("test", {
    watch: false,
    related: modifies,
    passWithNoTests: true,
  });
  try {
    const tous = (await vitest.globTestSpecs()).map((s) => s.moduleId);
    const lies = (await vitest.listFiles()).map((s) => s.moduleId);
    const gardes = tous.filter((f) => relatif(f).startsWith("tests/unit/ci/"));
    const lecteurs = tous.filter((f) => LIT_DES_FICHIERS.test(readFileSync(f, "utf8")));
    const liste = [...new Set([...lies, ...gardes, ...lecteurs].map(relatif))].sort();
    return {
      liste,
      total: tous.length,
      lies: lies.length,
      gardes: gardes.length,
      lecteurs: lecteurs.length,
    };
  } finally {
    await vitest.close();
  }
}

async function lister() {
  const debut = Date.now();
  const resultat = { decision: "tout", raisons: ["liste non calculée"], modifies: 0, liste: null };
  // Écrit AVANT le calcul : une coupure (délai dépassé) laisse une trace « tout ».
  ecrire(LISTE, resultat);
  try {
    const diff = diffDeLaPr();
    const raisons = raisonsDeToutLancer(diff, process.env.BASE_REF);
    resultat.modifies = diff.length;
    const modifies = diff.map((d) => path.join(RACINE, d.fichier)).filter((f) => existsSync(f));
    // La liste ciblée est calculée même quand la décision est « tout » (à titre indicatif).
    Object.assign(resultat, await selectionner(modifies));
    resultat.decision = raisons.length ? "tout" : "ciblés";
    resultat.raisons = raisons;
  } catch (e) {
    resultat.raisons = [`liste incalculable : ${String(e?.message ?? e).slice(0, 500)}`];
    console.log(`::warning::Ombre : ${resultat.raisons[0].replace(/\s+/g, " ")}`);
  }
  resultat.secondes = Math.round((Date.now() - debut) / 1000);
  ecrire(LISTE, resultat);
  resumer([
    "## Tests ciblés (ombre, sans effet sur le verdict)",
    "",
    `- Décision : **${resultat.decision}**`,
    ...resultat.raisons.map((r) => `- Raison : ${r}`),
    `- Fichiers de la PR : ${resultat.modifies}`,
    ...(resultat.liste
      ? [
          `- Liste ciblée : ${resultat.liste.length} fichiers de test sur ${resultat.total} (liés ${resultat.lies}, tests/unit/ci ${resultat.gardes}, lecteurs de fichiers ${resultat.lecteurs})`,
          `- Calcul : ${resultat.secondes} s`,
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
    if (blobs.length !== 4) resultat.raisons.push(`${blobs.length} rapport(s) sur 4`);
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
