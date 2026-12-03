/**
 * G9-11 : retour arrière, dans le conteneur de production.
 *
 *   node retablir.cjs --sauvegarde /tmp/sauvegarde.json --journal /tmp/journal.jsonl \
 *     --confirmation "RETABLIR LA SAUVEGARDE"
 *
 * Remet les anciennes valeurs des SEULS champs que l'application a écrits, sous le
 * même verrou : une ligne modifiée depuis l'application est laissée telle quelle.
 */
"use strict";

const fs = require("node:fs");

const PHRASE_RETABLIR = "RETABLIR LA SAUVEGARDE";
const CHAMPS_JSON = ["faq", "liens", "keywordsSecondary"];
/** Liste blanche par table, identique à celle d'`appliquer.cjs` (vérifié par test). */
const CHAMPS_PERMIS = {
  traduction: [
    "title",
    "alt",
    "caption",
    "description",
    "aiSummary",
    "metaTitle",
    "metaDescription",
    "ogTitle",
    "ogDescription",
    "embedTitle",
    "faq",
    "liens",
  ],
  image: ["keywordsPrimary", "keywordsSecondary"],
};

function lireJournal(texte) {
  return texte
    .split(/\r?\n/)
    .filter(Boolean)
    .map((ligne) => JSON.parse(ligne));
}

/**
 * `jsonNul` : la valeur qui remet une colonne JSON à NULL (`Prisma.DbNull`).
 * Seule une « intention » sert : le verrou écarte celles qui n'ont rien écrit.
 */
async function retablir({ prisma, sauvegarde, journal, jsonNul, noter = console.log }) {
  if (sauvegarde?.version !== 1) throw new Error("Version de sauvegarde inconnue : refus total");
  const bilan = { retablies: 0, sautees: 0 };
  const intentions = journal.filter((e) => e.type === "intention");
  if (intentions.length === 0) throw new Error("Journal sans aucune écriture : rien à rétablir");

  // Tout le journal est vérifié avant la première écriture : un écart refuse tout.
  const prevues = intentions.reverse().map((entree) => {
    if (!Object.hasOwn(CHAMPS_PERMIS, entree.table)) {
      throw new Error(`Table interdite : ${entree.table}`);
    }
    const image = entree.table === "image";
    const lignes = image ? sauvegarde.images : sauvegarde.traductions;
    const ancienne = lignes.find((l) => l.id === entree.id);
    if (!ancienne) throw new Error(`Ligne absente de la sauvegarde : ${entree.table} ${entree.id}`);
    if (!Array.isArray(entree.champs) || entree.champs.length === 0) {
      throw new Error("Entrée du journal sans champ : refus total");
    }
    for (const champ of entree.champs) {
      if (!CHAMPS_PERMIS[entree.table].includes(champ) || !Object.hasOwn(ancienne, champ)) {
        throw new Error(`Champ interdit ou absent de la sauvegarde : ${champ}`);
      }
    }
    if (Number.isNaN(Date.parse(entree.updatedAtApres))) {
      throw new Error("Date illisible dans le journal : refus total");
    }
    return { entree, image, ancienne };
  });

  for (const { entree, image, ancienne } of prevues) {
    const data = {};
    for (const champ of entree.champs) {
      data[champ] =
        ancienne[champ] === null && CHAMPS_JSON.includes(champ) ? jsonNul : ancienne[champ];
    }
    const modele = image ? prisma.imageAsset : prisma.imageAssetTranslation;
    const { count } = await modele.updateMany({
      where: { id: entree.id, updatedAt: new Date(entree.updatedAtApres) },
      data: { ...data, updatedAt: new Date() },
    });
    if (count === 1) bilan.retablies++;
    else bilan.sautees++;
    noter(`${count === 1 ? "rétablie" : "sautée"} : ${entree.table} ${entree.slug}`);
  }
  return bilan;
}

async function principal() {
  const argv = process.argv.slice(2);
  const option = (nom) => argv[argv.indexOf(`--${nom}`) + 1];
  if (option("confirmation") !== PHRASE_RETABLIR) {
    throw new Error("Phrase de confirmation absente ou inexacte : aucune écriture");
  }
  const sauvegarde = JSON.parse(fs.readFileSync(option("sauvegarde"), "utf8"));
  const journal = lireJournal(fs.readFileSync(option("journal"), "utf8"));
  const { PrismaClient, Prisma } = require("/app/prisma/generated/client");
  const prisma = new PrismaClient();
  try {
    const bilan = await retablir({ prisma, sauvegarde, journal, jsonNul: Prisma.DbNull });
    console.log(`Rétablies ${bilan.retablies}, sautées ${bilan.sautees}.`);
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = { CHAMPS_PERMIS, PHRASE_RETABLIR, lireJournal, retablir };

if (require.main === module) {
  principal().catch((erreur) => {
    console.error(`ERREUR : ${erreur.message}`);
    process.exit(1);
  });
}
