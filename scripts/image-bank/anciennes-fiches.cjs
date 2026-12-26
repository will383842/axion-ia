/**
 * Produit `private/image-bank/anciennes-fiches.json` : les textes des ANCIENNES fiches que
 * `seed-images.cjs --portee=maj-textes-lots` reporte en base (`lireLotAnciennes`).
 *
 *   node scripts/image-bank/anciennes-fiches.cjs    puis    node scripts/image-bank/anciens-textes.cjs
 *
 * Sources des textes : `docs/image-bank/propositions-essai/fiches-validees.json`, puis les fiches
 * du fondateur (`docs/image-bank/williams/` : `fiches.json` et `portraits.json`). À lancer après
 * chaque changement ; `src/server/image-bank/__tests__/seed-images-anciennes-fiches.spec.ts` rougit sinon.
 * Exclues : les images cachées (`images-masquees.ts`).
 * Les 6 portraits ont été écrits en base sans passer par le dépôt : leurs textes d'avant n'étant pas
 * dans `anciens-textes.json`, la portée les compte « retouchés à la main » et les saute.
 * `slug` est celui de l'IMAGE (clé en base) ; `slugPublic`, celui de l'adresse, en diffère pour
 * les fiches renommées par G9-3.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { CHAMPS_TEXTE, lireSlugsMasques } = require("../seed-images.cjs");

const RACINE = path.join(__dirname, "..", "..");
const SOURCE = path.join(RACINE, "docs/image-bank/propositions-essai/fiches-validees.json");
const FONDATEUR = ["fiches.json", "portraits.json"].map((f) =>
  path.join(RACINE, "docs/image-bank/williams", f),
);
const RENOMMAGES = path.join(RACINE, "src/lib/galerie/redirections-g9-3.ts");
const SORTIE = path.join(RACINE, "private/image-bank/anciennes-fiches.json");

/** Slug public → slug de l'image, lu dans `RENOMMAGES_SLUG`. */
function lireRenommages() {
  const bloc = /RENOMMAGES_SLUG[^{]*\{([^}]*)\}/.exec(fs.readFileSync(RENOMMAGES, "utf8"));
  const paires = [...(bloc?.[1] ?? "").matchAll(/"([^"]+)":\s*"([^"]+)"/g)];
  if (paires.length === 0) throw new Error("RENOMMAGES_SLUG illisible (redirections-g9-3.ts)");
  return new Map(paires.map(([, image, publie]) => [publie, image]));
}

function construire() {
  const masques = lireSlugsMasques();
  const renommages = lireRenommages();
  return [SOURCE, ...FONDATEUR]
    .flatMap((source) => JSON.parse(fs.readFileSync(source, "utf8")))
    .filter(({ slug }) => !masques.has(slug))
    .map(({ slug, module, fiche }) => ({
      slug: renommages.get(slug) ?? slug,
      slugPublic: slug,
      module,
      fiche: Object.fromEntries(CHAMPS_TEXTE.map((c) => [c, fiche[c]])),
    }));
}

module.exports = { construire, SORTIE };

if (require.main === module) {
  const fiches = construire();
  fs.mkdirSync(path.dirname(SORTIE), { recursive: true });
  fs.writeFileSync(SORTIE, `${JSON.stringify(fiches, null, 2)}\n`);
  console.log(`✓ ${fiches.length} anciennes fiches dans ${path.relative(RACINE, SORTIE)}`);
}
