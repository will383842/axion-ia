/**
 * Pose les textes du manifeste, publie (FR) et vérifie les 7 photos du fondateur.
 *
 * Essai à blanc par défaut (aucune écriture). `--ecrire` applique.
 * Usage : `pnpm photos-fondateur:publier [--ecrire] [--verifier-http <urlBase>]`
 *
 * Le script n'appelle PAS le service d'images : ses méthodes appellent `revalidateTag`, qui lève hors
 * d'une requête Next. Il écrit par Prisma dans une transaction (mêmes champs que le service), puis
 * purge le cache par la route interne de revalidation, en meilleur effort.
 * La barrière `seoScore ≥ 80` est dans l'action console : elle est contournée volontairement.
 */
import {
  analyserArguments,
  lireManifeste,
  nettoyerErreur,
  traiterPhotos,
  validerManifeste,
  verifierPages,
  type Dependances,
  type ImageLue,
} from "./publier-photos-fondateur.logic";

type Prisma = typeof import("../../../src/lib/prisma").prisma;

async function main(): Promise<number> {
  const opts = analyserArguments(process.argv.slice(2));
  const manifeste = lireManifeste();
  const problemes = validerManifeste(manifeste);
  if (problemes.length > 0) {
    for (const p of problemes) console.error(`[photos-fondateur] manifeste refusé : ${p}`);
    return 1;
  }

  let prisma: Prisma | null = null;
  try {
    prisma = (await import("../../../src/lib/prisma")).prisma;
    const db = prisma;
    console.log(
      opts.ecrire
        ? "[photos-fondateur] MODE ÉCRITURE (la barrière seoScore ≥ 80 de l'action console est contournée volontairement)"
        : "[photos-fondateur] ESSAI À BLANC : rien n'est écrit (ajouter --ecrire pour appliquer)",
    );

    const lire = async (slug: string): Promise<ImageLue[]> =>
      db.imageAsset.findMany({
        where: { slug },
        select: {
          id: true,
          licenseType: true,
          isActive: true,
          deletedAt: true,
          publishedAt: true,
          translations: {
            select: {
              languageCode: true,
              title: true,
              slug: true,
              alt: true,
              caption: true,
              description: true,
              metaTitle: true,
              metaDescription: true,
              ogTitle: true,
              ogDescription: true,
              aiSummary: true,
              isPublished: true,
            },
          },
        },
      });

    const deps: Dependances = {
      lire,
      ecrire: async (plan) => {
        await db.$transaction(async (tx) => {
          await tx.imageAssetTranslation.upsert({
            where: { imageId_languageCode: { imageId: plan.imageId, languageCode: "fr" } },
            update: { ...plan.fr, imageId: plan.imageId, languageCode: "fr" },
            create: { ...plan.fr, imageId: plan.imageId, languageCode: "fr", isPublished: false },
          });
          if (plan.en) {
            await tx.imageAssetTranslation.update({
              where: { imageId_languageCode: { imageId: plan.imageId, languageCode: "en" } },
              data: { alt: plan.en.alt, ...(plan.en.caption ? { caption: plan.en.caption } : {}) },
            });
          }
          if (plan.publierFr) {
            await tx.imageAssetTranslation.update({
              where: { imageId_languageCode: { imageId: plan.imageId, languageCode: "fr" } },
              data: { isPublished: true, publishedAt: new Date() },
            });
          }
          if (plan.poserPublishedAtImage) {
            await tx.imageAsset.updateMany({
              where: { id: plan.imageId, publishedAt: null },
              data: { publishedAt: new Date() },
            });
          }
        });
      },
      purger: async (etiquettes, chemins) => {
        try {
          const { revalidateContent } =
            await import("../../../src/server/content-gen/shared/revalidate-content");
          return await revalidateContent({ tags: etiquettes, paths: chemins });
        } catch (err) {
          return { ok: false, reason: nettoyerErreur(err) };
        }
      },
      indexNow: async (slugFr) => {
        try {
          const { contentIndexNowQueue } = await import("../../../src/server/queue/queues");
          if (!contentIndexNowQueue) return;
          const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
          await contentIndexNowQueue.add(`indexnow-image-${slugFr}`, {
            urls: [`${site}/fr/galerie/${slugFr}`],
            origin: "image-bank-publish",
          });
        } catch (err) {
          console.warn(`[photos-fondateur] IndexNow non posé : ${nettoyerErreur(err)}`);
        }
      },
      relireFr: async (imageId) =>
        db.imageAssetTranslation.findUnique({
          where: { imageId_languageCode: { imageId, languageCode: "fr" } },
          select: { isPublished: true, alt: true, slug: true },
        }),
      afficher: (l) => console.log(l),
      afficherErreur: (l) => console.error(l),
    };

    const bilan = await traiterPhotos(manifeste.photos, { ecrire: opts.ecrire }, deps);
    let echecs = bilan.echecs;
    if (opts.verifierHttp) {
      echecs += await verifierPages(manifeste.photos, opts.verifierHttp, {
        lire,
        recuperer: async (url) => {
          const rep = await fetch(url);
          return { statut: rep.status, corps: await rep.text() };
        },
        afficher: (l) => console.log(l),
        afficherErreur: (l) => console.error(l),
      });
    }
    console.log(`[photos-fondateur] terminé, ${echecs} échec(s)/signalement(s).`);
    return echecs > 0 ? 1 : 0;
  } finally {
    await prisma?.$disconnect().catch(() => undefined);
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`[photos-fondateur] FATAL ${nettoyerErreur(err)}`);
    process.exit(1);
  });
