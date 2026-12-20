// Pastilles du menu : « À relire » (jobs `needs_review`) et « Campagnes » (en cours).
// Mis en cache 30 s (même modèle que `getUnreadContactsCount` du layout de la console Axion-IA.com).
// Après une écriture : `rafraichirCompteurs()` (contrat-serveur.ts).
// Aucune erreur n'est avalée : une panne de base remonte à `error.tsx` de la console.

import "server-only";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { ETIQUETTE_COMPTEURS, filtreARelire, type CompteursMenu } from "./compteurs-donnees";

/** Nombre de contenus à relire (même définition que l'écran « À relire »). */
export function compterARelire(): Promise<number> {
  return prisma.contentGenJob.count({ where: filtreARelire() });
}

export const compterMenu = unstable_cache(
  async (): Promise<CompteursMenu> => {
    const [aRelire, campagnesEnCours] = await Promise.all([
      compterARelire(),
      prisma.coverageCampaign.count({ where: { status: "running", archivedAt: null } }),
    ]);
    return { aRelire, campagnesEnCours };
  },
  ["console-contenus-compteurs-menu"],
  { revalidate: 30, tags: [ETIQUETTE_COMPTEURS] },
);
