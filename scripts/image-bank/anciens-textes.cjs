/**
 * Tient `docs/image-bank/anciens-textes.json` : les empreintes de tous les textes que le dépôt
 * a portés pour les fiches des lots. `seed-images.cjs --portee=maj-textes-lots` s'en sert
 * pour reconnaître un ancien texte ; toute autre valeur en base est une retouche humaine.
 *
 *   node scripts/image-bank/anciens-textes.cjs              # ajoute les textes actuels
 *   node scripts/image-bank/anciens-textes.cjs <commit> …   # ajoute aussi ceux de ces commits
 *
 * À lancer après chaque changement de texte dans un `fiches.json` : le test
 * `seed-images-maj-textes-lots.spec.ts` rougit sinon. N'enlève jamais une empreinte.
 * N'y mettre que des commits passés par `main` : les autres n'ont jamais atteint la base.
 */
"use strict";

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const { CHAMPS_TEXTE, LOTS_SUPPLEMENTAIRES, empreinteTexte } = require("../seed-images.cjs");

const RACINE = path.join(__dirname, "..", "..");
const SORTIE = path.join(RACINE, "docs", "image-bank", "anciens-textes.json");

const anciens = fs.existsSync(SORTIE) ? JSON.parse(fs.readFileSync(SORTIE, "utf8")) : {};
const lire = (commit, fichier) =>
  commit
    ? execFileSync("git", ["show", `${commit}:${fichier}`], { cwd: RACINE, maxBuffer: 1 << 28 })
    : fs.readFileSync(path.join(RACINE, fichier));

for (const commit of [...process.argv.slice(2), null]) {
  for (const { dossier, facultatif } of LOTS_SUPPLEMENTAIRES) {
    const fichier = `docs/image-bank/${dossier}/fiches.json`;
    let source;
    try {
      source = lire(commit, fichier);
    } catch (err) {
      if (!commit && !(facultatif && err.code === "ENOENT")) throw err;
      console.warn(`… ${fichier} absent de ${commit ?? "ce dépôt"}`);
      continue;
    }
    for (const { slug, fiche } of JSON.parse(source.toString("utf8"))) {
      anciens[slug] ??= {};
      for (const champ of CHAMPS_TEXTE) {
        const empreintes = (anciens[slug][champ] ??= []);
        const e = empreinteTexte(fiche[champ]);
        if (!empreintes.includes(e)) empreintes.push(e);
      }
    }
  }
}
fs.writeFileSync(SORTIE, `${JSON.stringify(anciens, null, 2)}\n`);
console.log(`✓ ${Object.keys(anciens).length} fiches dans ${path.relative(RACINE, SORTIE)}`);
