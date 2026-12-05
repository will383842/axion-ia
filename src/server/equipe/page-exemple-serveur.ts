import "server-only";

// Câblage Prisma des deux lectures de `lienPageExemple` (EXEMPLE-1).
// `equipe.pages_exemple` est un RÉGLAGE, pas un interrupteur : hors `CLES_EQUIPE`.

import { prisma } from "@/lib/prisma";
import { CLE_PAGES_EXEMPLE, type LecteurPagesExemple } from "@/lib/equipe/page-exemple";

/** Condition d'une fiche servable : publiée, pas d'effacement demandé, accord de publication donné. */
export function conditionPagePubliee(slug: string) {
  return {
    slug,
    status: "publie",
    erasureRequestedAt: null,
    publicationConsentAt: { not: null },
  } as const;
}

export function lecteurPagesExemple(): LecteurPagesExemple {
  return {
    slugs: async () => {
      const ligne = await prisma.siteSetting.findUnique({
        where: { key: CLE_PAGES_EXEMPLE },
        select: { value: true },
      });
      const v = ligne?.value;
      return v &&
        typeof v === "object" &&
        !Array.isArray(v) &&
        Array.isArray((v as { slugs?: unknown }).slugs)
        ? ((v as { slugs: unknown[] }).slugs as string[])
        : [];
    },
    estPublie: async (slug) => {
      const f = await prisma.teamMember.findFirst({
        where: conditionPagePubliee(slug),
        select: { id: true },
      });
      return f !== null;
    },
  };
}
