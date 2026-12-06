/**
 * Retire le préfixe « Mise en situation : » de la légende des 7 fiches historiques.
 *
 * Essai à blanc par défaut (aucune écriture). `--ecrire` applique. Idempotent.
 * Usage : `pnpm galerie:retirer-mise-en-situation [--ecrire]`
 *
 * Ne touche qu'aux 7 slugs listés dans la logique, et qu'au champ `caption` de la traduction.
 * N'appelle PAS le service de la banque d'images : son `revalidateTag` lève hors d'une requête
 * Next. Écriture directe par Prisma (transaction), puis purge de cache en meilleur effort par la
 * route interne de revalidation. Une simple légende n'envoie rien à IndexNow (le service ne le
 * fait pas pour une édition de traduction).
 */
import {
  SLUGS_CONCERNES,
  analyserArguments,
  nettoyerErreur,
  retirerMentions,
} from "./retirer-mise-en-situation.logic";

async function main(): Promise<number> {
  const opts = analyserArguments(process.argv.slice(2));
  console.log(
    opts.ecrire
      ? "[mise-en-situation] MODE ÉCRITURE"
      : "[mise-en-situation] ESSAI À BLANC : rien n'est écrit (ajouter --ecrire pour appliquer)",
  );

  let prisma: Awaited<typeof import("../../../src/lib/prisma")>["prisma"] | undefined;
  try {
    ({ prisma } = await import("../../../src/lib/prisma"));
    const db = prisma;
    const { revalidateContent } =
      await import("../../../src/server/content-gen/shared/revalidate-content");

    const bilan = await retirerMentions(SLUGS_CONCERNES, opts.ecrire, {
      lire: (slug) =>
        db.imageAsset.findMany({
          where: { slug },
          select: {
            id: true,
            deletedAt: true,
            isActive: true,
            translations: { select: { languageCode: true, slug: true, caption: true } },
          },
        }),
      ecrire: async (imageId, modifs) => {
        await db.$transaction(
          modifs.map((m) =>
            db.imageAssetTranslation.update({
              where: { imageId_languageCode: { imageId, languageCode: m.languageCode } },
              data: { caption: m.caption },
            }),
          ),
        );
      },
      relire: async (imageId, langue) => {
        const t = await db.imageAssetTranslation.findUnique({
          where: { imageId_languageCode: { imageId, languageCode: langue } },
          select: { caption: true },
        });
        return t?.caption ?? null;
      },
      purger: async (etiquettes) => {
        try {
          const r = await revalidateContent({ tags: etiquettes });
          return r.reason ? { ok: r.ok, raison: r.reason } : { ok: r.ok };
        } catch (err) {
          return { ok: false, raison: nettoyerErreur(err) };
        }
      },
      afficher: (ligne) => console.log(ligne),
    });
    console.log(
      `[mise-en-situation] terminé, ${bilan.ecrites} légende(s) écrite(s), ${bilan.echecs} échec(s)/signalement(s).`,
    );
    return bilan.echecs > 0 ? 1 : 0;
  } finally {
    await prisma?.$disconnect().catch(() => undefined);
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`[mise-en-situation] FATAL ${nettoyerErreur(err)}`);
    process.exit(1);
  });
