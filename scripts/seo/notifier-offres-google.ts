#!/usr/bin/env tsx
/**
 * Envoie URL_UPDATED à Google pour toutes les offres /carrieres qui portent un JobPosting
 * (vivier compris, décision de Will du 09/12/2026). À lancer UNE fois la mise en ligne faite.
 *
 *   pnpm tsx scripts/seo/notifier-offres-google.ts              # essai à blanc : liste, n'appelle rien
 *   pnpm tsx scripts/seo/notifier-offres-google.ts --appliquer  # envoie (GOOGLE_INDEXING_API_ENABLED=true requis)
 *
 * Idempotent (identifiants de tâche déterministes) ; plafond de 200 adresses par jour, retraits
 * (offres expirées depuis moins de 48 h, URL_DELETED) envoyés avant les mises à jour.
 */
import { PrismaClient } from "../../prisma/generated/client";
import { notifierOffresGoogle } from "../../src/lib/careers/notifier-offres-google";
import { enqueueGoogleIndexingForUrls } from "../../src/server/content-gen/indexing/enqueue";
import { lireQuotaGoogle } from "../../src/server/content-gen/indexing/quota-google";

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const offres = await prisma.jobOffer.findMany({
      where: { status: "published" },
      select: {
        slug: true,
        status: true,
        filledAt: true,
        indexationTier: true,
        validThrough: true,
      },
    });
    const rapport = await notifierOffresGoogle({
      offres,
      appliquer: process.argv.includes("--appliquer"),
      interrupteurAllume: process.env.GOOGLE_INDEXING_API_ENABLED === "true",
      dejaEnvoyees: (await lireQuotaGoogle()) ?? 0,
      envoyer: async (urls, entityId, evenement) => {
        await enqueueGoogleIndexingForUrls({
          entityId,
          urls,
          origin: "manual",
          lifecycleEvent: evenement,
        });
      },
    });
    for (const u of rapport.urlsSupprimees) console.log(`DELETED ${u}`);
    for (const u of rapport.urls) console.log(u);
    console.log(
      `${rapport.urls.length} à mettre à jour · ${rapport.urlsSupprimees.length} à retirer · ${rapport.envoyees} envoyée(s)` +
        (rapport.raison === "essai-a-blanc"
          ? " · essai à blanc (ajouter --appliquer)"
          : rapport.raison === "interrupteur-eteint"
            ? " · GOOGLE_INDEXING_API_ENABLED n'est pas « true » : rien envoyé"
            : ""),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
