#!/usr/bin/env tsx
/**
 * Réamorce la référence du registre des URL sorties du plan du site, APRÈS une chute voulue et constatée.
 * À blanc par défaut : rien n'est écrit sans `--confirmer`. La liste des sorties est gardée.
 *
 *   tsx scripts/seo/reamorcer-registre-disparues.ts              # montre la référence actuelle
 *   tsx scripts/seo/reamorcer-registre-disparues.ts --confirmer  # la remet à zéro
 */
import { pathToFileURL } from "node:url";
import {
  CLE_REGISTRE_DISPARUES,
  lireRegistre,
  reamorcerRegistreDisparues,
  type PrismaRegistre,
} from "../../src/server/seo-pilotage/inventaire/registre-disparues";

export async function lancerReamorcage(
  prisma: Pick<PrismaRegistre, "contentGenConfig">,
  args: readonly string[],
): Promise<string> {
  const ligne = await prisma.contentGenConfig.findUnique({
    where: { key: CLE_REGISTRE_DISPARUES },
  });
  const r = lireRegistre(ligne?.value);
  const etat = `Référence actuelle : ${r.dernierTotal} adresses (dernier relevé sain : ${r.dernierJour || "aucun"}).`;
  if (!args.includes("--confirmer")) return `${etat} Rien n'est écrit : ajouter --confirmer.`;
  await reamorcerRegistreDisparues(prisma);
  return `${etat} Référence remise à zéro : le prochain plan sain la remplacera.`;
}

async function principal(): Promise<void> {
  const { PrismaClient } = await import("../../prisma/generated/client");
  const prisma = new PrismaClient();
  try {
    console.log(await lancerReamorcage(prisma, process.argv.slice(2)));
  } finally {
    await prisma.$disconnect();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  principal().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
