/**
 * G9-10a : écrit le texte LU dans les images (`ImageAssetTranslation.embeddedText`, FR).
 *
 *   node scripts/image-bank/transcrire-texte-images.cjs                 # essai à blanc (défaut)
 *   node scripts/image-bank/transcrire-texte-images.cjs --appliquer --sauvegarde /chemin/avant.json
 *   node scripts/image-bank/transcrire-texte-images.cjs --sauvegarder-seulement /chemin/avant.json
 *     # écrit l'état « avant » des lignes visées et s'arrête : AUCUNE écriture en base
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
  const o = { appliquer: false, sauvegarde: null, sauvegardeSeule: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--appliquer") o.appliquer = true;
    else if (argv[i] === "--sauvegarde") o.sauvegarde = argv[++i];
    else if (argv[i] === "--sauvegarder-seulement") o.sauvegardeSeule = argv[++i];
  }
  return o;
}

async function principal() {
  const options = lireArguments(process.argv.slice(2));
  const liste = lireTranscriptions();
  const acceptees = [];
  for (const e of liste) {
    const motif = motifRefuse(e.slug, e.texte);
    if (motif) console.log(`REFUSÉ  ${e.slug} : ${motif}`);
    else acceptees.push(e);
  }
  if (options.appliquer && !options.sauvegarde)
    throw new Error("--appliquer exige --sauvegarde <fichier.json> (état avant écriture)");

  let PrismaClient;
  try {
    ({ PrismaClient } = require("@prisma/client"));
  } catch {
    ({ PrismaClient } = require("/app/prisma/generated/client"));
  }
  const prisma = new PrismaClient();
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

module.exports = { motifRefuse, lireTranscriptions, lireArguments };
