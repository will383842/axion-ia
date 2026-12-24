/**
 * Semis de la galerie pour les parcours e2e (`galerie-parcours.spec.ts`), base LOCALE de test seulement.
 *
 * Rejoue le VRAI semeur du dépôt (`scripts/seed-images.cjs` : 133 images historiques et tous les lots de
 * `docs/image-bank`), puis pose deux fiches témoins qu’aucun lot ne fournit : une photo sous droits réservés et une image
 * jamais publiée. Idempotent. Un verrou Postgres fait passer les workers Playwright un par un.
 */
import { createRequire } from "node:module";
import path from "node:path";

const RACINE = path.join(import.meta.dirname, "..", "..", "..");
// Le semeur et le client Prisma sont en CommonJS.
const charger = createRequire(import.meta.url);
// Lu au chargement du semeur : à poser avant son chargement.
process.env.SEED_PUBLIC_DIR = path.join(RACINE, "public");

const { PrismaClient } = charger(path.join(RACINE, "prisma", "generated", "client"));
const { seed } = charger(path.join(RACINE, "scripts", "seed-images.cjs"));

/** Même garde que `visibilite-donnees.ts` : base locale, nom de base de test. */
function refuserAutreBase(url) {
  const u = new URL(url ?? "");
  const locale = ["localhost", "127.0.0.1"].includes(u.hostname);
  if (!locale || !/(_e2e|_test|_bac)(\W|$)/i.test(u.pathname)) {
    throw new Error("base non locale ou hors bac à sable : refus");
  }
}

const FICHIER = "axion-ia-citation-clarte-serenite-resultats-toujours-editorial";

const TEMOINS = [
  {
    slug: "e2e-galerie-photo-reservee",
    image: { licenseType: "all-rights-reserved", licenseUrl: null, publishedAt: new Date() },
    texte: { title: "Photo réservée des parcours de test", isPublished: true },
  },
  {
    slug: "e2e-galerie-jamais-publiee",
    image: { publishedAt: null },
    texte: { title: "Image jamais publiée des parcours de test", isPublished: false },
  },
];

/** Image cachée (`images-masquees.ts`). Sans vrai texte, sa fiche serait en noindex de toute façon et le test ne prouverait rien. */
const CACHEE = "axion-ia-audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre";

async function poserTemoins(db) {
  // Les listes publiques ne lient plus les fiches `noindex` (texte trop court). Le semis des anciennes images n'a pas
  // de description : on en pose une, comme en production où ces fiches ont leurs textes, avant la création des témoins.
  const sansTexte = await db.imageAssetTranslation.findMany({
    where: { languageCode: "fr", OR: [{ description: null }, { description: "" }] },
    select: { id: true, slug: true },
  });
  for (const { id, slug } of sansTexte) {
    await db.imageAssetTranslation.update({
      where: { id },
      data: {
        description: `Texte de test assez long pour que la fiche « ${slug} » soit indexable et reste liée depuis les listes de la galerie, comme en production.`,
      },
    });
  }
  await db.imageAssetTranslation.updateMany({
    where: { slug: CACHEE, languageCode: "fr" },
    data: {
      description:
        "Texte de test assez long pour que la fiche soit indexable si elle n'était pas cachée : seule la liste des images cachées doit la mettre en noindex.",
    },
  });
  for (const t of TEMOINS) {
    if (await db.imageAsset.findUnique({ where: { slug: t.slug }, select: { id: true } })) continue;
    await db.imageAsset.create({
      data: {
        slug: t.slug,
        filePath: `images/${FICHIER}.webp`,
        fileFormat: "webp",
        fileSize: 0,
        width: 1200,
        height: 800,
        orientation: "landscape",
        aspectRatio: "3:2",
        copyrightHolder: "AXION IA SAS",
        sourceType: "original",
        isActive: true,
        module: "audits",
        ...t.image,
        translations: {
          create: {
            languageCode: "fr",
            slug: t.slug,
            alt: t.texte.title,
            caption: t.texte.title,
            description: `Texte de test assez long pour que la fiche témoin « ${t.slug} » reste liée depuis les listes de la galerie.`,
            publishedAt: t.image.publishedAt,
            ...t.texte,
          },
        },
      },
    });
  }
}

async function main() {
  refuserAutreBase(process.env.DATABASE_URL);
  const db = new PrismaClient();
  try {
    await db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(7171)`;
        const dernier = TEMOINS[TEMOINS.length - 1].slug;
        // Les témoins sont posés en dernier : présents, tout le semis est déjà passé.
        if (await db.imageAsset.findUnique({ where: { slug: dernier }, select: { id: true } }))
          return;
        await seed(db, "toutes");
        await poserTemoins(db);
      },
      { maxWait: 120_000, timeout: 120_000 },
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
