/**
 * G9-10a : écrit le texte LU dans les images (`ImageAssetTranslation.embeddedText`, FR).
 *
 *   node scripts/image-bank/transcrire-texte-images.cjs                 # essai à blanc (défaut)
 *   node scripts/image-bank/transcrire-texte-images.cjs --appliquer --sauvegarde /chemin/avant.json
 *   node scripts/image-bank/transcrire-texte-images.cjs --sauvegarder-seulement /chemin/avant.json
 *     # écrit l'état « avant » des lignes visées et s'arrête : AUCUNE écriture en base
 *   node scripts/image-bank/transcrire-texte-images.cjs --retablir /chemin/avant.json            # essai
 *   node scripts/image-bank/transcrire-texte-images.cjs --retablir /chemin/avant.json --appliquer
 *     # rétablit embeddedText à sa valeur d'avant pour les ids de la sauvegarde, seulement si le
 *     # champ porte encore le texte de transcriptions.json. Essai à blanc sans --appliquer.
 *     # --retablir n'exige PAS --sauvegarde : la sauvegarde, c'est le fichier qu'il relit.
 *     # Le script lit ../../docs/image-bank/transcriptions.json : garder la disposition
 *     # scripts/image-bank/ + scripts/regles-fiche-images.cjs + docs/image-bank/ (cf. l'en-tête
 *     # de .github/workflows/galerie-textes-images.yml pour la marche complète).
 *
 * Source : `docs/image-bank/transcriptions.json` (versionné) = [{ "slug": "...", "texte": "..." }].
 * - N'écrit QUE `embeddedText`, en français, et seulement s'il est vide : jamais d'écrasement.
 * - Aucun DELETE, aucune autre colonne. Une sauvegarde JSON de l'état « avant » précède l'écriture.
 * - Refuse tout texte portant une promesse / un montant (`forbiddenClaimsFor`), une mention
 *   « générée par IA » ou des chevrons (< >).
 * - Aucun appel réseau payant : base de données seulement.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { forbiddenClaimsFor, FORBIDDEN_PRODUCTION_MENTION } = require("../regles-fiche-images.cjs");

const FICHIER = path.join(__dirname, "../../docs/image-bank/transcriptions.json");
const CHEVRONS = /[<>]/;

/** Motif refusé dans le texte (ou `null`). Pure : testable sans base. */
function motifRefuse(slug, texte) {
  if (typeof texte !== "string" || texte.trim() === "") return "texte vide";
  if (CHEVRONS.test(texte)) return "chevrons";
  if (FORBIDDEN_PRODUCTION_MENTION.test(texte)) return "mention du procédé de création";
  if (forbiddenClaimsFor("embeddedText", { slug }).test(texte)) return "promesse, montant ou ville";
  return null;
}

function lireTranscriptions(fichier = FICHIER) {
  const liste = JSON.parse(fs.readFileSync(fichier, "utf8"));
  if (!Array.isArray(liste)) throw new Error("transcriptions.json doit être un tableau");
  const vus = new Set();
  for (const e of liste) {
    if (!e || typeof e.slug !== "string" || typeof e.texte !== "string")
      throw new Error("entrée invalide : { slug, texte } attendus");
    if (vus.has(e.slug)) throw new Error(`slug en double : ${e.slug}`);
    vus.add(e.slug);
  }
  return liste;
}

function lireArguments(argv) {
  const o = { appliquer: false, sauvegarde: null, sauvegardeSeule: null, retablir: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--appliquer") o.appliquer = true;
    else if (argv[i] === "--sauvegarde") o.sauvegarde = argv[++i];
    else if (argv[i] === "--sauvegarder-seulement") o.sauvegardeSeule = argv[++i];
    else if (argv[i] === "--retablir") o.retablir = argv[++i];
  }
  return o;
}

/**
 * Plan de rétablissement : pour chaque ligne de la sauvegarde « avant », l'id, la valeur
 * d'avant et le texte attendu (celui de transcriptions.json) qui doit encore s'y trouver.
 * Pure : testable sans base.
 */
function planRetablissement(sauvegarde, liste) {
  if (!sauvegarde || !Array.isArray(sauvegarde.avant))
    throw new Error("sauvegarde invalide : { avant: [...] } attendu");
  const texteDe = new Map(liste.map((e) => [e.slug, e.texte]));
  return sauvegarde.avant
    .filter((l) => l && l.id != null)
    .map((l) => ({
      id: l.id,
      slug: l.slug,
      valeurAvant: l.embeddedText ?? null,
      texteEcrit: texteDe.get(l.slug) ?? null,
    }))
    .filter((p) => p.texteEcrit !== null);
}

async function retablir(prisma, options, liste) {
  const sauvegarde = JSON.parse(fs.readFileSync(options.retablir, "utf8"));
  const plan = planRetablissement(sauvegarde, liste);
  console.log(
    `${options.appliquer ? "RÉTABLIR" : "ESSAI À BLANC (rétablir)"} : ${plan.length} lignes`,
  );
  for (const p of plan) {
    if (!options.appliquer) {
      console.log(`  rétablirait ${p.slug}`);
      continue;
    }
    // Verrou : seulement si le champ porte encore le texte écrit par ce script.
    const r = await prisma.imageAssetTranslation.updateMany({
      where: { id: p.id, embeddedText: p.texteEcrit },
      data: { embeddedText: p.valeurAvant },
    });
    console.log(`${r.count === 1 ? "RÉTABLI" : "SAUTÉ  "} ${p.slug}`);
  }
}

function clientPrisma() {
  let PrismaClient;
  try {
    ({ PrismaClient } = require("@prisma/client"));
  } catch {
    ({ PrismaClient } = require("/app/prisma/generated/client"));
  }
  return new PrismaClient();
}

/**
 * `prisma` et `fichier` sont injectables pour les tests (tests/unit/ci/galerie-textes-images
 * exécute ce chemin de bout en bout avec un client en mémoire qui applique les clauses where).
 */
async function principal(argv = process.argv.slice(2), deps = {}) {
  const options = lireArguments(argv);
  const liste = lireTranscriptions(deps.fichier);
  // Rétablir AVANT la garde de l'écriture : `--retablir x --appliquer` n'a pas de --sauvegarde,
  // la sauvegarde est le fichier relu. (Défaut du REFUS c341ebe1 : la garde passait avant.)
  if (options.retablir) {
    const prisma = deps.prisma ?? clientPrisma();
    try {
      await retablir(prisma, options, liste);
    } finally {
      await prisma.$disconnect();
    }
    return;
  }
  const acceptees = [];
  for (const e of liste) {
    const motif = motifRefuse(e.slug, e.texte);
    if (motif) console.log(`REFUSÉ  ${e.slug} : ${motif}`);
    else acceptees.push(e);
  }
  if (options.appliquer && !options.sauvegarde)
    throw new Error("--appliquer exige --sauvegarde <fichier.json> (état avant écriture)");

  const prisma = deps.prisma ?? clientPrisma();
  try {
    const lignes = await prisma.imageAssetTranslation.findMany({
      where: { languageCode: "fr", slug: { in: acceptees.map((e) => e.slug) } },
      select: { id: true, slug: true, embeddedText: true },
    });
    const parSlug = new Map(lignes.map((l) => [l.slug, l]));
    const aEcrire = [];
    for (const e of acceptees) {
      const l = parSlug.get(e.slug);
      if (!l) console.log(`ABSENT  ${e.slug} : pas de fiche FR`);
      else if (l.embeddedText && l.embeddedText.trim() !== "")
        console.log(`GARDÉ   ${e.slug} : texte déjà présent`);
      else aEcrire.push({ ligne: l, texte: e.texte });
    }
    console.log(
      `${options.appliquer ? "APPLIQUER" : "ESSAI À BLANC"} : ${aEcrire.length} à écrire / ${liste.length} lues`,
    );
    if (options.sauvegardeSeule) {
      fs.writeFileSync(
        options.sauvegardeSeule,
        JSON.stringify(
          { date: new Date().toISOString(), avant: aEcrire.map((a) => a.ligne) },
          null,
          2,
        ),
      );
      console.log(`SAUVEGARDE SEULE : ${aEcrire.length} lignes sauvegardées, rien n'est écrit.`);
      return;
    }
    if (!options.appliquer) {
      for (const a of aEcrire) console.log(`  écrirait ${a.ligne.slug}`);
      return;
    }
    fs.writeFileSync(
      options.sauvegarde,
      JSON.stringify(
        { date: new Date().toISOString(), avant: aEcrire.map((a) => a.ligne) },
        null,
        2,
      ),
    );
    for (const a of aEcrire) {
      // Verrou : la clause `embeddedText` vide est revérifiée dans l'écriture elle-même.
      const r = await prisma.imageAssetTranslation.updateMany({
        where: { id: a.ligne.id, OR: [{ embeddedText: null }, { embeddedText: "" }] },
        data: { embeddedText: a.texte },
      });
      console.log(`${r.count === 1 ? "ÉCRIT " : "SAUTÉ "} ${a.ligne.slug}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  principal().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}

module.exports = {
  motifRefuse,
  lireTranscriptions,
  lireArguments,
  planRetablissement,
  principal,
};
