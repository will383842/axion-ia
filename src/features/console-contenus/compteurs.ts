// Pastilles du menu : « À relire » (fiches en attente) et « Campagnes » (en cours).
// Mis en cache 30 s (même modèle que `getUnreadContactsCount` du layout de la console Axion-IA.com).
// Les actions de la console invalident l'étiquette `console-contenus:compteurs`.
// Tolère les bases factices du build (`.catch(() => 0)`).

import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";

export const ETIQUETTE_COMPTEURS = "console-contenus:compteurs";

export interface CompteursMenu {
  readonly aRelire: number;
  readonly campagnesEnCours: number;
}

export const COMPTEURS_MENU_VIDES: CompteursMenu = { aRelire: 0, campagnesEnCours: 0 };

export const compterMenu = unstable_cache(
  async (): Promise<CompteursMenu> => {
    const [aRelire, campagnesEnCours] = await Promise.all([
      prisma.reviewQueue.count({ where: { status: "pending" } }).catch(() => 0),
      prisma.coverageCampaign
        .count({ where: { status: "running", archivedAt: null } })
        .catch(() => 0),
    ]);
    return { aRelire, campagnesEnCours };
  },
  ["console-contenus-compteurs-menu"],
  { revalidate: 30, tags: [ETIQUETTE_COMPTEURS] },
);
