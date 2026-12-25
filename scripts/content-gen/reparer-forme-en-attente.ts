/**
 * C40 — répare la FORME des fiches « pending » de la file de relecture (metaTitle, méta-description,
 * réponse sous le H1) avec `reparerForme`, sans appel de modèle. Texte déjà présent seulement.
 *
 * Lecture seule par défaut (`--dry-run`) ; `--apply` écrit la sortie réparée dans le job, de sorte
 * que l'écran d'approbation montre, et que la publication emploie, le texte réparé (l'empreinte du
 * texte change : un verdict ancien n'est plus réputé juger ce texte, la porte est rejouée).
 * Ne publie rien, n'approuve rien, ne touche ni le statut ni la file.
 *
 *   pnpm tsx scripts/content-gen/reparer-forme-en-attente.ts            # essai à blanc
 *   pnpm tsx scripts/content-gen/reparer-forme-en-attente.ts --apply
 */
import { prisma } from "@/lib/prisma";
import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";
import { reparerForme } from "@/server/content-gen/quality/reparer-forme";

const APPLIQUER = process.argv.includes("--apply");

async function main(): Promise<void> {
  const fiches = await prisma.reviewQueue.findMany({
    where: { status: "pending" },
    select: { id: true, job: { select: { id: true, contentType: true, outputJsonRaw: true } } },
  });
  let reparees = 0;
  for (const f of fiches) {
    const sortie = f.job.outputJsonRaw;
    if (typeof sortie !== "object" || sortie === null || Array.isArray(sortie)) continue;
    const avant = sortie as Record<string, unknown>;
    // Un texte corrigé à la main n'est jamais retouché.
    if (avant.correctionHumaine !== undefined) continue;
    const { sortie: apres, reparations } = reparerForme(avant, { contentType: f.job.contentType });
    if (reparations.length === 0) continue;
    reparees += 1;
    console.log(
      `${APPLIQUER ? "RÉPARÉE" : "à réparer"} fiche=${f.id} job=${f.job.id} gestes=${reparations.join(",")} ` +
        `empreinte ${empreinteSortie(avant)?.slice(0, 8)} -> ${empreinteSortie(apres)?.slice(0, 8)}`,
    );
    if (!APPLIQUER) continue;
    // Écrit seulement si la sortie n'a pas bougé depuis la lecture (jamais sur un texte relu entre-temps).
    await prisma.$transaction(async (tx) => {
      const frais = await tx.contentGenJob.findUnique({
        where: { id: f.job.id },
        select: { outputJsonRaw: true },
      });
      if (empreinteSortie(frais?.outputJsonRaw) !== empreinteSortie(avant)) {
        console.log(`  ignorée : le texte a changé depuis la lecture (job=${f.job.id})`);
        return;
      }
      await tx.contentGenJob.update({
        where: { id: f.job.id },
        data: { outputJsonRaw: apres as never },
      });
    });
  }
  console.log(
    `${fiches.length} fiche(s) pending, ${reparees} ${APPLIQUER ? "réparée(s)" : "à réparer (essai à blanc, rien écrit)"}.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
