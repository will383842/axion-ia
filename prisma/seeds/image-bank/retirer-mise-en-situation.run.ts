/**
 * Retire l'expression « mise en situation » des champs publics FR des 7 fiches historiques.
 *
 * Essai à blanc par défaut (aucune écriture) : par fiche et par champ, « contient / ne contient
 * plus » et les longueurs, jamais le texte. `--ecrire` applique. Idempotent.
 * Usage : `node_modules/.bin/tsx prisma/seeds/image-bank/retirer-mise-en-situation.run.ts [--ecrire]
 *         [--fiches=/chemin/fiches.json]`
 *
 * Le texte neuf vient de `docs/image-bank/williams/fiches.json` (par défaut, relatif à ce fichier ;
 * `--fiches=` si le dossier `docs` n'est pas dans l'image). Ne touche qu'aux 7 slugs de la logique,
 * qu'à la locale fr, et qu'aux champs texte de la traduction : ni licence, ni crédit, ni
 * publication, ni autres locales.
 * N'appelle PAS le service de la banque d'images : sa purge de cache lève hors d'une requête
 * Next. Écriture directe par Prisma, puis purge de cache en meilleur effort (revalidateContent, qui ne lève jamais ici ;
 * étiquettes ET chemins `/fr/galerie/<slug>` et `/fr/galerie`, car seuls les chemins purgent Cloudflare).
 * Les champs faq, liens et embeddedText contenant encore l'expression ne sont pas réécrits par ce
 * script : ils sont signalés, à corriger à la main. Une édition de texte n'envoie rien à IndexNow.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  SLUGS_CONCERNES,
  analyserArgumentsReecriture,
  indexerSources,
  nettoyerErreur,
  reecrireChamps,
  type ChampReecrit,
  type TraductionFr,
} from "./retirer-mise-en-situation.logic";

const CHEMIN_FICHES_DEFAUT = fileURLToPath(
  new URL("../../../docs/image-bank/williams/fiches.json", import.meta.url),
);

const SELECTION_FR = {
  slug: true,
  title: true,
  alt: true,
  caption: true,
  description: true,
  aiSummary: true,
  metaTitle: true,
  metaDescription: true,
  ogTitle: true,
  ogDescription: true,
  embedTitle: true,
  embeddedText: true,
  faq: true,
  liens: true,
} as const;

async function main(): Promise<number> {
  const opts = analyserArgumentsReecriture(process.argv.slice(2));
  console.log(
    opts.ecrire
      ? "[mise-en-situation] MODE ÉCRITURE"
      : "[mise-en-situation] ESSAI À BLANC : rien n'est écrit (ajouter --ecrire pour appliquer)",
  );

  const sources = indexerSources(
    JSON.parse(readFileSync(opts.fiches ?? CHEMIN_FICHES_DEFAUT, "utf8")) as unknown,
  );

  let prisma: Awaited<typeof import("../../../src/lib/prisma")>["prisma"] | undefined;
  try {
    ({ prisma } = await import("../../../src/lib/prisma"));
    const db = prisma;
    const { revalidateContent } =
      await import("../../../src/server/content-gen/shared/revalidate-content");

    const bilan = await reecrireChamps(SLUGS_CONCERNES, sources, opts.ecrire, {
      lire: async (slug) => {
        const images = await db.imageAsset.findMany({
          where: { slug },
          select: {
            id: true,
            deletedAt: true,
            isActive: true,
            translations: { where: { languageCode: "fr" }, select: SELECTION_FR },
          },
        });
        return images.map((i) => ({
          id: i.id,
          deletedAt: i.deletedAt,
          isActive: i.isActive,
          fr: (i.translations[0] as TraductionFr | undefined) ?? null,
        }));
      },
      ecrire: async (imageId, modifs) => {
        await db.imageAssetTranslation.update({
          where: { imageId_languageCode: { imageId, languageCode: "fr" } },
          data: modifs as Partial<Record<ChampReecrit, string>>,
        });
      },
      relire: async (imageId) => {
        const t = await db.imageAssetTranslation.findUnique({
          where: { imageId_languageCode: { imageId, languageCode: "fr" } },
          select: SELECTION_FR,
        });
        return (t as TraductionFr | null) ?? null;
      },
      purger: async (etiquettes, chemins) => {
        try {
          const r = await revalidateContent({ tags: etiquettes, paths: chemins });
          return r.reason ? { ok: r.ok, raison: r.reason } : { ok: r.ok };
        } catch (err) {
          return { ok: false, raison: nettoyerErreur(err) };
        }
      },
      afficher: (ligne) => console.log(ligne),
    });
    console.log(
      `[mise-en-situation] terminé, ${bilan.ecrites} champ(s) écrit(s), ${bilan.echecs} échec(s)/signalement(s).`,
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
