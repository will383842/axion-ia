/**
 * Fabrique `annuaire/filtres/communes-france.json` à partir de deux paquets publics d'Etalab,
 * décompressés à la main (ils ne sont pas des dépendances du site) :
 *
 *   npm pack @etalab/decoupage-administratif@6.1.0   (codes INSEE, noms, codes postaux, population)
 *   npm pack @etalab/fr-bounding-boxes@0.1.3         (rectangles des contours IGN ADMIN EXPRESS)
 *
 *   node scripts/apporteurs/generer-communes.mjs <dossier decoupage> <dossier bounding-boxes>
 *
 * Le point d'une commune est le CENTRE DU RECTANGLE qui englobe son contour. Sans rectangle
 * (arrondissements municipaux, communes créées depuis la source), les colonnes restent vides :
 * aucune coordonnée n'est devinée.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const [, , dossierDecoupage, dossierRectangles] = process.argv;
if (!dossierDecoupage || !dossierRectangles) {
  console.error("usage : generer-communes.mjs <decoupage/package> <bounding-boxes/package>");
  process.exit(1);
}
const lire = (...p) => JSON.parse(readFileSync(path.join(...p), "utf8"));

const communes = lire(dossierDecoupage, "data", "communes.json");
const rectangles = new Map(
  lire(dossierRectangles, "dist", "communes.json").map((r) => [r.id.split(":").at(-1), r.bbox]),
);

/** Commune fusionnée : le rectangle de toutes ses anciennes communes connues. */
function centre(c) {
  const boites = [c.code, ...(c.anciensCodes ?? [])].map((x) => rectangles.get(x)).filter(Boolean);
  if (boites.length === 0) return ["", ""];
  const milieu = (min, max) =>
    ((Math.min(...boites.map((b) => b[min])) + Math.max(...boites.map((b) => b[max]))) / 2).toFixed(
      4,
    );
  return [milieu(1, 3), milieu(0, 2)];
}

// L'annuaire ne connaît que la métropole et les départements d'outre-mer.
const lignes = communes
  .filter((c) => c.zone !== "com")
  .filter((c) => c.type === "commune-actuelle" || c.type === "arrondissement-municipal")
  .sort((a, b) => (a.code < b.code ? -1 : 1))
  .map((c) =>
    [c.code, c.nom, (c.codesPostaux ?? []).join(","), ...centre(c), c.population ?? ""].join("|"),
  );

const sortie = path.resolve("src/features/apporteurs-reseau/annuaire/filtres/communes-france.json");
writeFileSync(
  sortie,
  `${JSON.stringify({
    source:
      "Etalab, Licence Ouverte 2.0 : @etalab/decoupage-administratif 6.1.0 (2026-11-23) ; @etalab/fr-bounding-boxes 0.1.3 (2017-09-12, contours IGN ADMIN EXPRESS)",
    genere: new Date().toISOString().slice(0, 10),
    colonnes: "insee|nom|codes postaux|latitude|longitude|population",
    lignes: lignes.join("\n"),
  })}\n`,
);
console.log(
  `${lignes.length} lignes, sans point : ${lignes.filter((l) => l.includes("|||")).length}`,
);
