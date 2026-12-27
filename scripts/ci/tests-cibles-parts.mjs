/**
 * « Tests unitaires ciblés » (PR pages) en plusieurs parts.
 *
 *   decouper <n> <total> : lit `ombre/liste.json` (voir `tests-cibles-ombre.mjs lister`), partage la liste à
 *                          jouer (la suite ENTIÈRE si la décision n'est pas « ciblés » ou si la liste est vide)
 *                          en <total> parts équilibrées par durée, écrit la part <n> et la liste entière.
 *   verifier <total>     : au verdict, exige une preuve par part, la même liste entière partout, et
 *                          union des parts = liste entière, sans doublon.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fichiersDeTest, lireRepartition } from "./couverture-morceaux.mjs";

const DOSSIER = "parts";

/**
 * Partage glouton (durée décroissante), identique dans chaque job : mêmes entrées, mêmes parts.
 * @param {string[]} liste
 * @param {number} total
 * @param {Map<string, number>} durees
 * @returns {string[][]}
 */
export function partager(liste, total, durees) {
  const connues = [...durees.values()].sort((a, b) => a - b);
  const defaut = connues.length ? connues[Math.floor(connues.length / 2)] : 1;
  const poids = (f) => durees.get(f) ?? defaut;
  const parts = Array.from({ length: total }, () => ({
    charge: 0,
    fichiers: /** @type {string[]} */ ([]),
  }));
  const tries = [...new Set(liste)].sort((a, b) => poids(b) - poids(a) || (a < b ? -1 : 1));
  for (const f of tries) {
    const cible = parts.reduce((a, b) => (b.charge < a.charge ? b : a));
    cible.fichiers.push(f);
    cible.charge += poids(f);
  }
  return parts.map((p) => p.fichiers.sort());
}

/** La liste à jouer : la ciblée, sinon toute la suite. Jamais rien. */
export function listeAJouer(resultat, toutes) {
  return resultat.decision === "ciblés" && resultat.liste?.length ? resultat.liste : toutes();
}

/** Les raisons de refuser les preuves des parts ; tableau vide = union exacte. */
export function defauts(total, lire) {
  const raisons = [];
  const lignes = (nom) => {
    try {
      return lire(nom).split("\n").filter(Boolean);
    } catch {
      return [];
    }
  };
  const vus = [];
  let entiere = null;
  for (let n = 1; n <= total; n++) {
    const part = lignes(`partie-${n}.txt`);
    const complete = lignes(`complete-${n}.txt`);
    if (!part.length || !complete.length) {
      raisons.push(`part ${n}/${total} absente ou vide`);
      continue;
    }
    entiere ??= complete;
    if (complete.join("\n") !== entiere.join("\n")) {
      raisons.push(
        `part ${n}/${total} : liste entière différente de celle des autres parts, relancer TOUS les jobs, pas seulement ceux en échec`,
      );
    }
    vus.push(...part);
  }
  if (raisons.length) return raisons;
  if (new Set(vus).size !== vus.length) raisons.push("un fichier est dans deux parts");
  if ([...vus].sort().join("\n") !== [...entiere].sort().join("\n")) {
    raisons.push(`union des parts (${vus.length}) différente de la liste (${entiere.length})`);
  }
  return raisons;
}

function decouper(n, total) {
  const resultat = JSON.parse(readFileSync(path.join("ombre", "liste.json"), "utf8"));
  const liste = [...listeAJouer(resultat, fichiersDeTest)].sort();
  const durees = new Map(
    lireRepartition().morceaux.flatMap((m) => Object.entries(m.fichiers ?? {})),
  );
  const part = partager(liste, total, durees)[n - 1];
  if (!part?.length) {
    console.error(
      `::error::Part ${n}/${total} vide (liste de ${liste.length} fichiers) : rien à jouer.`,
    );
    process.exit(1);
  }
  mkdirSync(DOSSIER, { recursive: true });
  writeFileSync(path.join(DOSSIER, `partie-${n}.txt`), `${part.join("\n")}\n`);
  writeFileSync(path.join(DOSSIER, `complete-${n}.txt`), `${liste.join("\n")}\n`);
  console.log(
    `Décision « ${resultat.decision} » : part ${n}/${total}, ${part.length} fichiers sur ${liste.length}.`,
  );
}

function verifier(total) {
  const raisons = defauts(total, (nom) => readFileSync(path.join(DOSSIER, nom), "utf8"));
  if (raisons.length) {
    for (const r of raisons) console.error(`::error::Tests ciblés : ${r}.`);
    process.exit(1);
  }
  console.log(`Les ${total} parts couvrent toute la liste, sans doublon.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [commande, ...args] = process.argv.slice(2);
  const nombres = args.map(Number);
  const entiers = nombres.every((x) => Number.isInteger(x) && x > 0);
  if (commande === "decouper" && entiers && nombres.length === 2 && nombres[0] <= nombres[1]) {
    decouper(...nombres);
  } else if (commande === "verifier" && entiers && nombres.length === 1) {
    verifier(nombres[0]);
  } else {
    console.error("usage: tests-cibles-parts.mjs decouper <n> <total> | verifier <total>");
    process.exit(2);
  }
}
