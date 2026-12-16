/**
 * G9-11, plan §10 : phase APPLIQUER, dans le conteneur de production (CommonJS,
 * node seul). Trois temps, trois commandes :
 *
 *   node appliquer.cjs exporter --sortie /tmp/sauvegarde.json
 *   node appliquer.cjs extraire --sauvegarde /tmp/sauvegarde.json --fiches /tmp/f.json
 *     --sortie /tmp/avant.json   (seul fichier autorisé à quitter le serveur)
 *   node appliquer.cjs ecrire --sauvegarde /tmp/sauvegarde.json --fiches /tmp/f.json \
 *     --confirmation "APPLIQUER LES FICHES VALIDEES"
 *
 * `ecrire` ne s'exécute qu'à partir d'une sauvegarde complète FR + EN déjà faite.
 * Écriture ligne par ligne, verrou `updatedAt` : une ligne modifiée depuis la
 * sauvegarde est sautée. Seuls les champs de la liste blanche sont écrits.
 * Jamais de suppression, jamais de changement d'adresse ni de publication.
 * Chaque ligne « J {json} » de la sortie est le journal du retour arrière.
 */
"use strict";

const fs = require("node:fs");

const PHRASE_APPLIQUER = "APPLIQUER LES FICHES VALIDEES";
const LANGUES = ["fr", "en"];

/** Champ → longueur maximale en base (`null` : texte libre). */
const CHAMPS_TRADUCTION = {
  title: 255,
  alt: 255,
  caption: 500,
  description: null,
  aiSummary: null,
  metaTitle: 255,
  metaDescription: 255,
  ogTitle: 255,
  ogDescription: 255,
  embedTitle: 255,
  faq: null,
  liens: null,
};
const CHAMPS_IMAGE = { keywordsPrimary: 255, keywordsSecondary: null };

function lireArguments(argv) {
  const options = { commande: argv[0] };
  for (let i = 1; i < argv.length; i += 2) options[argv[i].replace(/^--/, "")] = argv[i + 1];
  return options;
}

const journaliser = (entree) => console.log(`J ${JSON.stringify(entree)}`);

/** Les colonnes `faq` et `liens` viennent d'une migration antérieure : sans elles, rien n'est écrit. */
async function exigerColonneFaq(prisma) {
  try {
    await prisma.imageAssetTranslation.findMany({ select: { faq: true, liens: true }, take: 1 });
  } catch {
    throw new Error(
      "Les colonnes « faq » et « liens » n'existent pas en production : la migration de la page doit être en ligne avant d'appliquer.",
    );
  }
}

async function exporter(prisma) {
  await exigerColonneFaq(prisma);
  const filtre = { languageCode: { in: LANGUES } };
  const attendues = await prisma.imageAssetTranslation.count({ where: filtre });
  const traductions = await prisma.imageAssetTranslation.findMany({
    where: filtre,
    orderBy: { id: "asc" },
  });
  const imagesAttendues = await prisma.imageAsset.count();
  const images = await prisma.imageAsset.findMany({
    select: { id: true, keywordsPrimary: true, keywordsSecondary: true, updatedAt: true },
  });
  if (attendues === 0 || traductions.length !== attendues || images.length !== imagesAttendues) {
    throw new Error(
      `Sauvegarde incomplète : ${traductions.length}/${attendues} textes, ${images.length}/${imagesAttendues} images`,
    );
  }
  return { version: 1, date: new Date().toISOString(), traductions, images };
}

/** Relit le fichier : une sauvegarde illisible ou vide arrête tout. */
function lireSauvegarde(chemin) {
  const sauvegarde = JSON.parse(fs.readFileSync(chemin, "utf8"));
  if (
    sauvegarde.version !== 1 ||
    !Array.isArray(sauvegarde.traductions) ||
    !Array.isArray(sauvegarde.images) ||
    sauvegarde.traductions.length === 0 ||
    sauvegarde.images.length === 0
  ) {
    throw new Error("Sauvegarde illisible : aucune écriture");
  }
  return sauvegarde;
}

const garder = (ligne, cles) => Object.fromEntries(cles.map((c) => [c, ligne[c]]));

/**
 * Les valeurs AVANT des seules lignes FR publiées visées, champs réécrits seulement :
 * c'est ce qui part en artefact public et sert au retour arrière.
 */
function extraire(sauvegarde, fiches) {
  const slugs = new Set(fiches.map((f) => f.slug));
  const visees = sauvegarde.traductions.filter(
    (t) => t.languageCode === "fr" && t.isPublished === true && slugs.has(t.slug),
  );
  const ids = new Set(visees.map((t) => t.imageId));
  const cles = ["id", "imageId", "languageCode", "slug", "isPublished", "updatedAt"];
  return {
    version: 1,
    date: sauvegarde.date,
    traductions: visees.map((t) => garder(t, [...cles, ...Object.keys(CHAMPS_TRADUCTION)])),
    images: sauvegarde.images
      .filter((i) => ids.has(i.id))
      .map((i) => garder(i, ["id", "updatedAt", ...Object.keys(CHAMPS_IMAGE)])),
  };
}

/** Lien interne du site, en français ; jamais l'agenda en ligne (`/fr/appel`). */
const LIEN_INTERNE = /^\/fr(?:\/[a-z0-9-]+)+$/;
const estTexte = (v) => typeof v === "string" && v.trim() !== "";

/**
 * Dernier filet, dans le conteneur : la forme de chaque champ. La liste blanche
 * exacte des liens est contrôlée sur le runner (`controler.mjs`) ; ici, tout lien
 * qui n'est pas une adresse interne `/fr/…`, ou qui vise `/fr/appel`, arrête tout.
 */
function verifierForme(champ, valeur) {
  const bonne =
    champ === "liens"
      ? Array.isArray(valeur) &&
        valeur.every(
          (l) => typeof l === "string" && LIEN_INTERNE.test(l) && !/^\/fr\/appel(?:\/|$)/.test(l),
        )
      : champ === "faq"
        ? Array.isArray(valeur) &&
          valeur.every(
            (q) =>
              q !== null &&
              typeof q === "object" &&
              Object.keys(q).sort().join(",") === "question,reponse" &&
              estTexte(q.question) &&
              estTexte(q.reponse),
          )
        : champ === "keywordsSecondary"
          ? Array.isArray(valeur) && valeur.every(estTexte)
          : typeof valeur === "string";
  if (!bonne) throw new Error(`forme invalide : ${champ}`);
}

function valeursDe(fiche, champs) {
  const valeurs = {};
  for (const [champ, longueur] of Object.entries(champs)) {
    const valeur = fiche[champ];
    const vide = Array.isArray(valeur) ? valeur.length === 0 : !String(valeur ?? "").trim();
    if (vide) throw new Error(`champ vide : ${champ}`);
    verifierForme(champ, valeur);
    if (longueur && [...valeur].length > longueur) throw new Error(`champ trop long : ${champ}`);
    if (/[<>]/.test(JSON.stringify(valeur))) throw new Error(`caractère < ou > : ${champ}`);
    valeurs[champ] = valeur;
  }
  return valeurs;
}

const identiques = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Ne garde que ce qui change. */
const changements = (ligne, valeurs) =>
  Object.fromEntries(Object.entries(valeurs).filter(([c, v]) => !identiques(ligne[c], v)));

/** Une ligne : intention journalisée, puis écriture sous verrou `updatedAt`. */
async function ecrireLigne({ modele, table, ligne, data, slug, journal, maintenant }) {
  const updatedAtApres = maintenant();
  journal({
    type: "intention",
    table,
    id: ligne.id,
    slug,
    champs: Object.keys(data),
    updatedAtApres: updatedAtApres.toISOString(),
  });
  const { count } = await modele.updateMany({
    where: { id: ligne.id, updatedAt: new Date(ligne.updatedAt) },
    data: { ...data, updatedAt: updatedAtApres },
  });
  journal({ type: count === 1 ? "ecrite" : "sautee", table, id: ligne.id, slug });
  return count === 1;
}

async function ecrire({
  prisma,
  sauvegarde,
  fiches,
  journal = journaliser,
  maintenant = () => new Date(),
}) {
  await exigerColonneFaq(prisma);
  const publiees = sauvegarde.traductions.filter((t) => t.languageCode === "fr" && t.isPublished);
  if (!Array.isArray(fiches) || fiches.length === 0 || publiees.length < fiches.length) {
    throw new Error("Nombre de lignes inattendu : aucune écriture");
  }
  // Tout le fichier est vérifié avant la première écriture.
  const prevues = fiches.map(({ slug, fiche }) => ({
    slug,
    traduction: valeursDe(fiche, CHAMPS_TRADUCTION),
    image: valeursDe(fiche, CHAMPS_IMAGE),
  }));
  const bilan = { ecrites: 0, inchangees: 0, sautees: 0 };

  for (const { slug, traduction, image } of prevues) {
    const lignes = sauvegarde.traductions.filter((t) => t.languageCode === "fr" && t.slug === slug);
    if (lignes.length !== 1 || !lignes[0].isPublished) {
      journal({ type: "sautee", slug, raison: "ligne absente, ambiguë ou dépubliée" });
      bilan.sautees++;
      continue;
    }
    const ligne = lignes[0];
    const asset = sauvegarde.images.find((i) => i.id === ligne.imageId);
    const dataTraduction = changements(ligne, traduction);
    const dataImage = asset ? changements(asset, image) : {};
    if (Object.keys(dataTraduction).length === 0 && Object.keys(dataImage).length === 0) {
      bilan.inchangees++;
      continue;
    }
    const commun = { slug, journal, maintenant };
    if (Object.keys(dataTraduction).length > 0) {
      const fait = await ecrireLigne({
        ...commun,
        modele: prisma.imageAssetTranslation,
        table: "traduction",
        ligne,
        data: dataTraduction,
      });
      if (!fait) {
        bilan.sautees++;
        continue;
      }
    }
    if (Object.keys(dataImage).length > 0) {
      await ecrireLigne({
        ...commun,
        modele: prisma.imageAsset,
        table: "image",
        ligne: asset,
        data: dataImage,
      });
    }
    bilan.ecrites++;
  }
  return bilan;
}

async function principal() {
  const options = lireArguments(process.argv.slice(2));
  if (options.commande === "ecrire" && options.confirmation !== PHRASE_APPLIQUER) {
    throw new Error("Phrase de confirmation absente ou inexacte : aucune écriture");
  }
  if (!["exporter", "extraire", "ecrire"].includes(options.commande)) {
    throw new Error("Commande attendue : exporter, extraire ou ecrire");
  }
  if (options.commande === "extraire") {
    const extrait = extraire(
      lireSauvegarde(options.sauvegarde),
      JSON.parse(fs.readFileSync(options.fiches, "utf8")),
    );
    fs.writeFileSync(options.sortie, JSON.stringify(extrait), { flag: "wx" });
    console.log(`Valeurs avant : ${extrait.traductions.length} fiche(s).`);
    return;
  }
  const { PrismaClient } = require("/app/prisma/generated/client");
  const prisma = new PrismaClient();
  try {
    if (options.commande === "exporter") {
      const sauvegarde = await exporter(prisma);
      fs.writeFileSync(options.sortie, JSON.stringify(sauvegarde), { flag: "wx" });
      const relue = lireSauvegarde(options.sortie);
      if (relue.traductions.length !== sauvegarde.traductions.length) {
        throw new Error("Sauvegarde relue différente : arrêt");
      }
      console.log(
        `Sauvegarde : ${relue.traductions.length} textes, ${relue.images.length} images.`,
      );
    } else {
      const bilan = await ecrire({
        prisma,
        sauvegarde: lireSauvegarde(options.sauvegarde),
        fiches: JSON.parse(fs.readFileSync(options.fiches, "utf8")),
      });
      console.log(
        `Écrites ${bilan.ecrites}, inchangées ${bilan.inchangees}, sautées ${bilan.sautees}.`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = {
  CHAMPS_IMAGE,
  CHAMPS_TRADUCTION,
  PHRASE_APPLIQUER,
  ecrire,
  exporter,
  extraire,
  lireSauvegarde,
};

if (require.main === module) {
  principal().catch((erreur) => {
    console.error(`ERREUR : ${erreur.message}`);
    process.exit(1);
  });
}
