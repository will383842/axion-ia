/**
 * Tient `docs/image-bank/anciens-textes.json` : les empreintes de tous les textes que le dépôt
 * a portés pour les fiches des lots et les anciennes fiches reprises. `seed-images.cjs --portee=maj-textes-lots` s'en sert
 * pour reconnaître un ancien texte ; toute autre valeur en base est une retouche humaine.
 *
 *   node scripts/image-bank/anciens-textes.cjs              # ajoute les textes actuels
 *   node scripts/image-bank/anciens-textes.cjs <commit> …   # ajoute aussi ceux de ces commits
 *
 * À lancer après chaque changement de texte dans un `fiches.json` : le test
 * `seed-images-maj-textes-lots.spec.ts` rougit sinon. N'enlève jamais une empreinte.
 * Exception voulue, faite à la main : 41 empreintes retirées exprès (28 « FAQ vide » et les 13
 * du slug retiré). Le script, lui, n'en enlève aucune.
 * Un champ absent ou vide n'est PAS un ancien texte : en base, c'est une valeur vidée à la main.
 * N'y mettre que des commits passés par `main` : les autres n'ont jamais atteint la base.
 */
"use strict";

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const {
  CHAMPS_TEXTE,
  LOTS_SUPPLEMENTAIRES,
  empreinteTexte,
  lireLotAnciennes,
} = require("../seed-images.cjs");

const RACINE = path.join(__dirname, "..", "..");
const SORTIE = path.join(RACINE, "docs", "image-bank", "anciens-textes.json");

const anciens = fs.existsSync(SORTIE) ? JSON.parse(fs.readFileSync(SORTIE, "utf8")) : {};
const lire = (commit, fichier) =>
  commit
    ? execFileSync("git", ["show", `${commit}:${fichier}`], { cwd: RACINE, maxBuffer: 1 << 28 })
    : fs.readFileSync(path.join(RACINE, fichier));

/** Une fiche du dépôt → ajoute l'empreinte de chacun de ses champs (absent ou vide : ignoré). */
function ajouter(slug, fiche) {
  anciens[slug] ??= {};
  for (const champ of CHAMPS_TEXTE) {
    const empreintes = (anciens[slug][champ] ??= []);
    if ((fiche[champ] ?? "").length === 0) continue;
    const e = empreinteTexte(fiche[champ]);
    if (!empreintes.includes(e)) empreintes.push(e);
  }
}

// Anciennes fiches : leurs textes vivent dans ce fichier, sous leur slug PUBLIC. Seules celles
// que la portée vise sont suivies, sous le slug de l'image (la clé en base).
const ANCIENNES = "docs/image-bank/propositions-essai/fiches-validees.json";
const slugImage = new Map(lireLotAnciennes().fiches.map((f) => [f.slugPublic, f.slug]));

const SOURCES = [
  ...LOTS_SUPPLEMENTAIRES.map(({ dossier, facultatif }) => ({
    fichier: `docs/image-bank/${dossier}/fiches.json`,
    facultatif,
  })),
  { fichier: ANCIENNES },
  // Fiches du fondateur, suivies sous leur slug, déjà celui de l'image.
  { fichier: "docs/image-bank/williams/fiches.json" },
  { fichier: "docs/image-bank/williams/portraits.json" },
];

for (const commit of [...process.argv.slice(2), null]) {
  for (const { fichier, facultatif } of SOURCES) {
    let source;
    try {
      source = lire(commit, fichier);
    } catch (err) {
      if (!commit && !(facultatif && err.code === "ENOENT")) throw err;
      console.warn(`… ${fichier} absent de ${commit ?? "ce dépôt"}`);
      continue;
    }
    for (const { slug, fiche } of JSON.parse(source.toString("utf8"))) {
      if (fichier !== ANCIENNES) ajouter(slug, fiche);
      else if (slugImage.has(slug)) ajouter(slugImage.get(slug), fiche);
    }
  }
}

// Textes posés par une migration, et non par un fichier de fiches
// (prisma/migrations/20261205130000_seo_meta_v3_galerie_citation).
const TITRE_CITATION = "Citation IA en entreprise : la valeur, c’est l’impact";
const META_CITATION =
  "« L’intelligence artificielle n’a de valeur que par l’impact qu’elle crée. » Une image-citation d’Axion-IA, à réutiliser avec crédit sous licence CC BY 4.0.";
ajouter("axion-ia-citation-intelligence-artificielle-valeur-impact-editorial", {
  title: TITRE_CITATION,
  metaTitle: TITRE_CITATION,
  ogTitle: TITRE_CITATION,
  metaDescription: META_CITATION,
  ogDescription: META_CITATION,
  caption:
    "Cette image publiée par Axion-IA reprend une phrase : l’intelligence artificielle n’a de valeur que par l’impact qu’elle crée. Elle sert à lancer la discussion sur ce que les outils d’IA changent vraiment au travail dans une entreprise. Réutilisable avec crédit, sous licence CC BY 4.0.",
});

fs.writeFileSync(SORTIE, `${JSON.stringify(anciens, null, 2)}\n`);
console.log(`✓ ${Object.keys(anciens).length} fiches dans ${path.relative(RACINE, SORTIE)}`);
