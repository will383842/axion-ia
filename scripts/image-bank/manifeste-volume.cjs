/**
 * Manifeste du volume de la banque d'images : `{ "<uuid>/<fichier>.webp": "<slug>" }`.
 *
 *   node manifeste-volume.cjs --dir /var/data/image-bank --sortie /tmp/manifeste.json
 *
 * Lecture seule : parcourt `<dir>/<uuid>/*.webp` et lit `ImageAsset.id` + `slug` en base. Ne
 * touche à aucun fichier du volume. Sert d'entrée à `ecrire-xmp.mts --manifeste` (les fichiers du
 * volume se nomment `<uuid>/image-lg.webp`, le slug ne se lit qu'en base).
 * Dossier absent ou vide, ou aucun fichier relié à une fiche : échec (jamais de manifeste vide).
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Pure : { id → slug } et liste de chemins relatifs → manifeste + fichiers sans fiche. */
function construireManifeste(fichiers, slugParId) {
  const manifeste = {};
  const sansFiche = [];
  for (const rel of fichiers) {
    const slug = slugParId.get(rel.split("/")[0]);
    if (slug) manifeste[rel] = slug;
    else sansFiche.push(rel);
  }
  return { manifeste, sansFiche };
}

function lister(dir) {
  const fichiers = [];
  for (const sous of fs.readdirSync(dir)) {
    if (!UUID.test(sous)) continue;
    const dossier = path.join(dir, sous);
    if (!fs.statSync(dossier).isDirectory()) continue;
    for (const nom of fs.readdirSync(dossier))
      if (/\.webp$/i.test(nom)) fichiers.push(`${sous}/${nom}`);
  }
  return fichiers;
}

function arg(nom) {
  const i = process.argv.indexOf(nom);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function principal() {
  const dir = arg("--dir");
  const sortie = arg("--sortie");
  if (!dir || !sortie) throw new Error("Usage : --dir <volume> --sortie <manifeste.json>");
  const fichiers = lister(dir);
  if (fichiers.length === 0) throw new Error(`Aucun WebP <uuid>/<fichier> dans ${dir}`);
  let PrismaClient;
  try {
    ({ PrismaClient } = require("@prisma/client"));
  } catch {
    ({ PrismaClient } = require("/app/prisma/generated/client"));
  }
  const prisma = new PrismaClient();
  try {
    const lignes = await prisma.imageAsset.findMany({ select: { id: true, slug: true } });
    const { manifeste, sansFiche } = construireManifeste(
      fichiers,
      new Map(lignes.map((l) => [l.id, l.slug])),
    );
    if (Object.keys(manifeste).length === 0) throw new Error("Aucun fichier relié à une fiche.");
    fs.writeFileSync(sortie, JSON.stringify(manifeste));
    console.log(
      `Manifeste : ${Object.keys(manifeste).length} fichiers reliés à une fiche, ${sansFiche.length} sans fiche (ignorés).`,
    );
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

module.exports = { construireManifeste };
