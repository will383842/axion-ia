/**
 * Corrige en base ce que le FICHIER dit de lui-même, pour les images de `public/images/` :
 * largeur, hauteur, orientation, ratio, taille et empreinte (`fileHash`). Remplit aussi
 * `thumbnailPath` et `avifPath` s'ils sont vides et que le fichier existe.
 *
 *   node corriger-dimensions.cjs                                        # essai à blanc (défaut)
 *   node corriger-dimensions.cjs --sauvegarder-seulement /tmp/avant.json  # valeurs d'avant, rien d'écrit en base
 *   node corriger-dimensions.cjs --appliquer --sauvegarde /tmp/avant.json
 *   node corriger-dimensions.cjs --retablir /tmp/avant.json               # essai du retour arrière
 *   node corriger-dimensions.cjs --retablir /tmp/avant.json --appliquer
 *
 * - Ne crée rien, ne supprime rien, ne touche ni texte, ni `isPublished`, ni `isActive`.
 * - Seules les lignes dont `filePath` est `images/<nom>.webp` sont lues : les images déposées
 *   par la console (volume `image-bank`) sont mesurées à l'import et ne sont pas concernées.
 * - Fichier absent : ligne gardée telle quelle. Fichier illisible : TOUT est refusé.
 * - `updatedAt` est conservé (l'image n'a pas changé, sa date ne doit pas mentir), sauf si une
 *   empreinte déjà écrite diffère du fichier : là, l'image a vraiment été remplacée.
 * - Une seule transaction, relue avant validation. Un 2e passage n'écrit rien.
 * - Retour arrière : une date qui a bougé depuis l'écriture (retouche de la fiche) est gardée.
 *
 * Dans le conteneur, le script et `seed-images.cjs` sont copiés côte à côte dans /tmp
 * (workflow `image-bank-seed.yml`, portée « corriger-dimensions »).
 * Garde : `tests/unit/seo/seed-images-corriger-dimensions.spec.ts`.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const semis = [
  path.join(__dirname, "seed-images.cjs"), // conteneur
  path.join(__dirname, "..", "seed-images.cjs"), // dépôt
].find((f) => fs.existsSync(f));
if (!semis) throw new Error("seed-images.cjs introuvable à côté du script");
const { faitsDuFichier, RACINE_PUBLIC } = require(semis);

const CHEMIN = /^\/?(images\/[A-Za-z0-9._-]+)\.webp$/;
const CHAMPS_FICHIER = ["width", "height", "orientation", "aspectRatio", "fileSize", "fileHash"];
const CHAMPS_CHEMIN = ["thumbnailPath", "avifPath"];
const SELECTION = Object.fromEntries(
  ["id", "slug", "filePath", "updatedAt", ...CHAMPS_FICHIER, ...CHAMPS_CHEMIN].map((c) => [
    c,
    true,
  ]),
);

function lireArguments(argv) {
  const o = { appliquer: false, sauvegarde: null, sauvegardeSeule: null, retablir: null };
  const valeur = (i) => {
    if (!argv[i] || argv[i].startsWith("--")) throw new Error(`${argv[i - 1]} exige un fichier`);
    return argv[i];
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--appliquer") o.appliquer = true;
    else if (argv[i] === "--sauvegarde") o.sauvegarde = valeur(++i);
    else if (argv[i] === "--sauvegarder-seulement") o.sauvegardeSeule = valeur(++i);
    else if (argv[i] === "--retablir") o.retablir = valeur(++i);
    else throw new Error(`argument inconnu : ${argv[i]}`);
  }
  if (o.sauvegardeSeule && o.appliquer) {
    throw new Error("--sauvegarder-seulement et --appliquer s'excluent");
  }
  if (o.appliquer && !o.retablir && !o.sauvegarde) {
    throw new Error("--appliquer exige --sauvegarde <fichier.json> (valeurs d'avant)");
  }
  return o;
}

/** Ce qui change dans la ligne d'après ses fichiers ; `null` si le WebP est absent. */
function ecartsDe(ligne, racine) {
  const base = CHEMIN.exec(ligne.filePath)[1];
  const faits = faitsDuFichier(`${base}.webp`, racine);
  if (!faits) return null;
  const ecarts = {};
  for (const c of CHAMPS_FICHIER) if (ligne[c] !== faits[c]) ecarts[c] = faits[c];
  const existe = (f) => fs.existsSync(path.join(racine, f));
  if (!ligne.thumbnailPath && existe(`${base}-thumb.webp`)) {
    ecarts.thumbnailPath = `${base}-thumb.webp`;
  }
  if (!ligne.avifPath && existe(`${base}.avif`)) ecarts.avifPath = `${base}.avif`;
  return ecarts;
}

/**
 * Écrit la sauvegarde sans jamais écraser un fichier existant, puis la relit. `ecritLe` : la
 * date que l'écriture posera sur les images remplacées ; `null` si on ne fait que sauvegarder.
 */
function sauvegarder(fichier, plan, ecritLe = null) {
  const lignes = plan.map((p) => ({
    id: p.ligne.id,
    slug: p.ligne.slug,
    avant: Object.fromEntries(Object.keys(p.ecarts).map((c) => [c, p.ligne[c] ?? null])),
    updatedAt: p.ligne.updatedAt,
    apres: p.ecarts,
  }));
  fs.writeFileSync(
    fichier,
    JSON.stringify({ version: 1, date: new Date().toISOString(), ecritLe, lignes }, null, 2),
    { flag: "wx" },
  );
  if (JSON.parse(fs.readFileSync(fichier, "utf8")).lignes.length !== plan.length) {
    throw new Error("sauvegarde illisible : aucune écriture");
  }
}

async function corriger(prisma, options, { journal, racine }) {
  const lues = await prisma.imageAsset.findMany({
    where: {
      deletedAt: null,
      OR: [{ filePath: { startsWith: "images/" } }, { filePath: { startsWith: "/images/" } }],
    },
    select: SELECTION,
    orderBy: { slug: "asc" },
  });
  const lignes = lues.filter((l) => CHEMIN.test(l.filePath));
  const bilan = { lues: lignes.length, absents: 0, justes: 0, aCorriger: 0, corrigees: 0 };
  if (lignes.length === 0) throw new Error("aucune image lue en base : le passage ne prouve rien");
  const plan = [];
  const illisibles = [];
  for (const ligne of lignes) {
    let ecarts;
    try {
      ecarts = ecartsDe(ligne, racine);
    } catch (err) {
      illisibles.push(`${ligne.slug} : ${err.message}`);
      continue;
    }
    if (ecarts === null) {
      bilan.absents++;
      journal.log(`  … ${ligne.slug} (fichier absent : ligne gardée)`);
    } else if (Object.keys(ecarts).length === 0) bilan.justes++;
    else plan.push({ ligne, ecarts });
  }
  bilan.aCorriger = plan.length;
  for (const { ligne, ecarts } of plan) {
    const detail = Object.entries(ecarts).map(
      ([c, v]) => `${c} ${JSON.stringify(ligne[c] ?? null)} → ${JSON.stringify(v)}`,
    );
    journal.log(`  ~ ${ligne.slug} : ${detail.join(" ; ")}`);
  }
  if (illisibles.length > 0) {
    throw new Error(`REFUS, rien n'est écrit :\n  - ${illisibles.join("\n  - ")}`);
  }

  if (options.sauvegardeSeule) sauvegarder(options.sauvegardeSeule, plan);
  else if (options.appliquer && plan.length > 0) {
    const ecritLe = new Date();
    sauvegarder(options.sauvegarde, plan, ecritLe);
    await prisma.$transaction(
      async (tx) => {
        for (const { ligne, ecarts } of plan) {
          const remplacee = Boolean(ligne.fileHash) && "fileHash" in ecarts;
          // Verrou : la ligne n'a pas bougé depuis la lecture, sinon retour arrière complet.
          const r = await tx.imageAsset.updateMany({
            where: { id: ligne.id, filePath: ligne.filePath, updatedAt: ligne.updatedAt },
            data: { ...ecarts, updatedAt: remplacee ? ecritLe : ligne.updatedAt },
          });
          if (r.count !== 1) throw new Error(`ligne modifiée entre-temps : ${ligne.slug}`);
          const relue = await tx.imageAsset.findUnique({
            where: { id: ligne.id },
            select: SELECTION,
          });
          const reste = ecartsDe(relue, racine);
          if (!reste || Object.keys(reste).length > 0) {
            throw new Error(`écart restant après écriture : ${ligne.slug}`);
          }
        }
      },
      { timeout: 120000, maxWait: 30000 },
    );
    bilan.corrigees = plan.length;
  }
  journal.log(
    `── ${options.appliquer ? "APPLIQUÉ" : "ESSAI À BLANC (0 écriture)"} : ${bilan.lues} lues, ${bilan.justes} déjà justes, ${bilan.aCorriger} à corriger, ${bilan.corrigees} corrigées, ${bilan.absents} fichiers absents ──`,
  );
  return bilan;
}

/**
 * Remet les valeurs d'avant, ligne par ligne, si elle porte encore ce que le script a écrit.
 * La date d'avant n'est remise que sur une ligne qui porte encore la date de l'écriture ; une
 * date qui a bougé depuis (mots-clés retouchés, par exemple) est gardée.
 */
async function retablir(prisma, options, { journal }) {
  const { lignes, ecritLe } = JSON.parse(fs.readFileSync(options.retablir, "utf8"));
  if (!Array.isArray(lignes)) throw new Error("sauvegarde invalide");
  const permis = new Set([...CHAMPS_FICHIER, ...CHAMPS_CHEMIN]);
  for (const l of lignes) {
    const champs = Object.keys(l.avant);
    if (!champs.every((c) => permis.has(c) && c in l.apres)) {
      throw new Error(`sauvegarde invalide : ${l.slug}`);
    }
  }
  const bilan = { lues: lignes.length, retablies: 0, sautees: 0 };
  for (const l of lignes) {
    if (!options.appliquer) {
      journal.log(`  rétablirait ${l.slug}`);
      continue;
    }
    const actuelle = await prisma.imageAsset.findUnique({
      where: { id: l.id },
      select: { updatedAt: true },
    });
    const intacte = ecritLe && actuelle?.updatedAt.getTime() === new Date(ecritLe).getTime();
    const r = actuelle
      ? await prisma.imageAsset.updateMany({
          where: { id: l.id, ...l.apres, updatedAt: actuelle.updatedAt },
          data: { ...l.avant, updatedAt: intacte ? new Date(l.updatedAt) : actuelle.updatedAt },
        })
      : { count: 0 };
    if (r.count === 1) bilan.retablies++;
    else {
      bilan.sautees++;
      journal.log(`  SAUTÉ ${l.slug} (modifiée depuis)`);
    }
  }
  journal.log(
    `── ${options.appliquer ? "RÉTABLI" : "ESSAI À BLANC (0 écriture)"} : ${bilan.retablies} sur ${bilan.lues}, ${bilan.sautees} sautée(s) ──`,
  );
  return bilan;
}

async function principal(argv = process.argv.slice(2), deps = {}) {
  const options = lireArguments(argv);
  const contexte = { journal: deps.journal ?? console, racine: deps.racine ?? RACINE_PUBLIC };
  let prisma = deps.prisma;
  if (!prisma) {
    const { PrismaClient } = require("/app/prisma/generated/client");
    prisma = new PrismaClient();
  }
  try {
    return await (options.retablir ? retablir : corriger)(prisma, options, contexte);
  } finally {
    if (!deps.prisma) await prisma.$disconnect();
  }
}

module.exports = { lireArguments, ecartsDe, principal };

if (require.main === module) {
  principal().catch((e) => {
    console.error(`✗ ${e.message}`);
    process.exit(1);
  });
}
