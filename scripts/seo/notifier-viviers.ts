// Prévient Google (URL_UPDATED) de relire les offres en vivier publiées et indexables.
// Passage unique, ESSAI À BLANC par défaut : liste les adresses, n'envoie rien.
//
//   npx tsx scripts/seo/notifier-viviers.ts              # essai à blanc
//   npx tsx scripts/seo/notifier-viviers.ts --appliquer  # envoi (sur demande de Will)
//
// L'envoi exige GOOGLE_INDEXING_API_ENABLED=true ; plafond de 200 adresses par jour.
import { prisma } from "@/lib/prisma";
import { isJobOfferIndexable, SLUGS_OFFRES_REDIRIGEES } from "@/lib/careers/job-offers";
import { estOffreVivier } from "@/lib/careers/offre-ouverte";
import { enqueueGoogleIndexingForUrls } from "@/server/content-gen/indexing/enqueue";
import { notifierViviers } from "@/server/careers/notifier-viviers";

async function main(): Promise<void> {
  const appliquer = process.argv.includes("--appliquer");
  const r = await notifierViviers({
    appliquer,
    interrupteurAllume: process.env.GOOGLE_INDEXING_API_ENABLED === "true",
    lister: async () => {
      const rows = await prisma.jobOffer.findMany({
        where: { status: "published", filledAt: null },
        select: {
          slug: true,
          status: true,
          filledAt: true,
          indexationTier: true,
          validThrough: true,
        },
      });
      return rows
        .filter((o) => isJobOfferIndexable(o))
        .map((o) => o.slug)
        .filter((s) => estOffreVivier(s) && !SLUGS_OFFRES_REDIRIGEES.includes(s));
    },
    envoyer: async (url) => {
      await enqueueGoogleIndexingForUrls({
        entityId: `joboffer-vivier-${url.split("/").pop()}`,
        urls: [url],
        origin: "manual",
        lifecycleEvent: "update",
      });
    },
  });
  console.log(appliquer ? "Mode : envoi" : "Mode : essai à blanc (rien envoyé)");
  for (const a of r.adresses) console.log(`  ${a}`);
  console.log(`Envoyées : ${r.envoyees} · restantes : ${r.restantes}`);
  if (r.refus) console.log(`Refus : ${r.refus}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
