#!/usr/bin/env node
/**
 * Répartition des fichiers de test Vitest entre les 5 morceaux de « Gate A · couverture »
 * (job `gate-a-couverture-morceau`), PAR DURÉE et non plus par ordre de fichiers (`--shard=N/4`).
 *
 * Pourquoi : `--shard` découpe dans l'ordre. Mesure d'un run : 919 / 828 / 783 / 1056 s, le morceau 3
 * dépassait 15 min. La liste des fichiers de chaque morceau vit dans `scripts/ci/couverture-morceaux.jsonc`
 * (durées relevées une fois par le rapporteur `rapporteur-durees-vitest.mjs`, puis figées : elles ne sont pas remesurées à chaque run ; répartition gloutonne par durée décroissante, à régénérer à la main avec `repartir`).
 *
 * 2026-12-22 : 4 -> 5 morceaux. À 4, chaque ligne de commande pesait ~115,6 ko (garde à 120 ko, limite système
 * 131 ko) et la suite gagne ~165 fichiers par jour. Durées régénérées depuis les journaux des runs 51157527351,
 * 51166087822 et 51174393470 : temps des tests MESURÉ par fichier (médiane, vitesse des runners neutralisée) ;
 * préparation + collecte ESTIMÉES par fichier, calées sur leur total mesuré en CI.
 *
 * Usage :
 *   node scripts/ci/couverture-morceaux.mjs <n>            fichiers du morceau n (1 à 5), un par ligne
 *   node scripts/ci/couverture-morceaux.mjs repartir <durees.json>
 *                                                          recalcule le fichier JSON depuis les durées
 *                                                          mesurées. Les produire :
 *                                                          SORTIE_DUREES=durees.json GITHUB_ACTIONS=true \\
 *                                                          pnpm exec vitest run \\
 *                                                          --reporter=scripts/ci/rapporteur-durees-vitest.mjs
 *                                                          (suite entière, ~35 min sur 4 cœurs ; le rapporteur
 *                                                          `json` de Vitest ne donne que la durée des tests,
 *                                                          sans préparation ni collecte : 1/3 du temps réel.)
 *
 * Garanties (verrouillées par tests/unit/ci/la-suite-vitest-tourne-une-fois.spec.ts) :
 *  - tout fichier de test que Vitest découvre est dans EXACTEMENT un morceau ;
 *  - un fichier ABSENT du JSON (nouveau test) est attribué automatiquement, de façon déterministe
 *    (même résultat dans les cinq jobs), au morceau le moins chargé : jamais d'oubli ;
 *  - un fichier du JSON qui n'existe plus est ignoré ; un fichier listé deux fois est compté une fois,
 *    dans le premier morceau qui le porte : jamais de doublon.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const TOTAL = 5;
/** Octets d'un morceau = somme des (longueur du chemin + 3) ; la spec garde 110000, on vise 100000. */
export const OCTETS_PAR_FICHIER = 3;
export const LIMITE_OCTETS = 100000;
const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
// `.jsonc` et non `.json` : le fichier liste des chemins de tests, dont certains portent le nom de gabarits
// d'e-mail en sommeil ; la garde `aucun-e-mail-ne-parle-de-financement-tiers` lit tout `scripts/**/*.json`
// et rougirait. Prettier écrit le `.jsonc` avec des virgules finales : `lireRepartition` les tolère.
export const FICHIER_REPARTITION = path.join(RACINE, "scripts", "ci", "couverture-morceaux.jsonc");

/** Lit le fichier de répartition (JSON, virgules finales tolérées). */
export function lireRepartition(chemin = FICHIER_REPARTITION) {
  return JSON.parse(readFileSync(chemin, "utf8").replace(/,(\s*[}\]])/g, "$1"));
}

/** Fichiers de test connus de Vitest (include/exclude de vitest.config.ts), chemins relatifs en `/`. */
export function fichiersDeTest(cwd = RACINE) {
  const sortie = execFileSync(
    process.execPath,
    [path.join(cwd, "node_modules/vitest/vitest.mjs"), "list", "--filesOnly"],
    {
      cwd,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  return sortie
    .split("\n")
    .map((l) => l.trim().split(path.sep).join("/"))
    .filter((l) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(l))
    .sort();
}

/**
 * @param {string[]} existants fichiers de test présents
 * @param {{morceaux: {fichiers: Record<string, number>}[]}} repartition contenu du JSON
 * @returns {string[][]} TOTAL listes triées
 */
export function repartir(existants, repartition) {
  const presents = new Set(existants);
  const morceaux = Array.from({ length: TOTAL }, () => ({ charge: 0, octets: 0, fichiers: [] }));
  const vus = new Set();
  const durees = [];
  (repartition.morceaux ?? []).slice(0, TOTAL).forEach((m, i) => {
    for (const [f, d] of Object.entries(m.fichiers ?? {})) {
      if (!presents.has(f) || vus.has(f)) continue;
      vus.add(f);
      morceaux[i].fichiers.push(f);
      morceaux[i].charge += d;
      morceaux[i].octets += f.length + OCTETS_PAR_FICHIER;
      durees.push(d);
    }
  });
  // Fichier nouveau : durée présumée = médiane des durées connues, puis glouton (ordre alphabétique).
  durees.sort((a, b) => a - b);
  const mediane = durees.length ? durees[Math.floor(durees.length / 2)] : 1;
  for (const f of existants) {
    if (vus.has(f)) continue;
    vus.add(f);
    // Le moins chargé en durée PARMI ceux qui restent sous la limite d'octets après ajout ; si aucun,
    // le plus court en octets (la ligne de commande d'un morceau est un seul argument : E2BIG).
    const cout = f.length + OCTETS_PAR_FICHIER;
    const indices = morceaux.map((_, i) => i);
    const sous = indices.filter((i) => morceaux[i].octets + cout < LIMITE_OCTETS);
    const cible = sous.length
      ? sous.reduce((a, i) => (morceaux[i].charge < morceaux[a].charge ? i : a))
      : indices.reduce((a, i) => (morceaux[i].octets < morceaux[a].octets ? i : a));
    morceaux[cible].fichiers.push(f);
    morceaux[cible].charge += mediane;
    morceaux[cible].octets += cout;
  }
  return morceaux.map((m) => m.fichiers.sort());
}

/**
 * Durées mesurées → JSON de répartition (glouton, durée décroissante).
 * @param {{name: string, secondes: number}[]} durees une entrée par fichier, `name` absolu ou relatif
 *   (produit par `scripts/ci/rapporteur-durees-vitest.mjs`).
 */
export function construire(durees, racine = RACINE) {
  const duree = new Map();
  for (const r of durees) {
    const rel = path.relative(racine, path.resolve(racine, r.name)).split(path.sep).join("/");
    duree.set(rel, Math.round(r.secondes * 100) / 100);
  }
  const tries = [...duree].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const morceaux = Array.from({ length: TOTAL }, () => ({ charge_s: 0, fichiers: {} }));
  for (const [f, d] of tries) {
    const cible = morceaux.reduce((a, b, i) => (b.charge_s < morceaux[a].charge_s ? i : a), 0);
    morceaux[cible].fichiers[f] = d;
    morceaux[cible].charge_s = Math.round((morceaux[cible].charge_s + d) * 100) / 100;
  }
  for (const m of morceaux) {
    m.fichiers = Object.fromEntries(
      Object.entries(m.fichiers).sort(([a], [b]) => (a < b ? -1 : 1)),
    );
  }
  return {
    commentaire:
      "Généré par `node scripts/ci/couverture-morceaux.mjs repartir <durees.json>` (voir l'en-tête de ce script : durées en secondes par fichier, préparation + collecte + exécution, GITHUB_ACTIONS=true). Un fichier absent d'ici est attribué automatiquement ; on peut régénérer à tout moment, rien d'autre à éditer.",
    total: TOTAL,
    morceaux,
  };
}

function principal(args) {
  if (args[0] === "repartir") {
    const json = construire(JSON.parse(readFileSync(args[1], "utf8")));
    writeFileSync(FICHIER_REPARTITION, JSON.stringify(json, null, 2) + "\n");
    for (const [i, m] of json.morceaux.entries()) {
      console.log(`morceau ${i + 1}: ${Object.keys(m.fichiers).length} fichiers, ${m.charge_s} s`);
    }
    return;
  }
  const n = Number(args[0]);
  if (!Number.isInteger(n) || n < 1 || n > TOTAL) {
    console.error(`usage: couverture-morceaux.mjs <1..${TOTAL}> | repartir <rapport.json>`);
    process.exit(2);
  }
  const repartition = lireRepartition();
  const liste = repartir(fichiersDeTest(), repartition)[n - 1];
  if (!liste.length) {
    console.error(`morceau ${n} vide : refus de lancer une couverture sur rien.`);
    process.exit(1);
  }
  console.log(liste.join("\n"));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal(process.argv.slice(2));
}
