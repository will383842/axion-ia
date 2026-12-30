// Numéros d'entreprises vérifiées depuis plus de cinq ans (durée citée dans la notice). Le retrait est PROPOSÉ :
// rien ne part sans le clic d'une personne. La ligne reste, avec sa réponse et ses dates.

import { prisma } from "@/lib/prisma";

export const DUREE_NUMEROS_VERIFIES_ANS = 5;

/** Cinq années de calendrier avant `maintenant`. */
export function limiteDesNumeros(maintenant: Date): Date {
  const d = new Date(maintenant);
  d.setUTCFullYear(d.getUTCFullYear() - DUREE_NUMEROS_VERIFIES_ANS);
  return d;
}

const anciens = (limite: Date) => ({
  effaceeAt: null,
  verifieeAt: { lt: limite },
  OR: [{ siren: { not: null } }, { siret: { not: null } }],
});

export interface NumerosAnciens {
  readonly nombre: number;
  readonly apporteurs: number;
  readonly plusAncien: Date | null;
}

export async function lireNumerosAnciens(limite: Date): Promise<NumerosAnciens> {
  const l = await prisma.apporteurVerification.groupBy({
    by: ["apporteurId"],
    where: anciens(limite),
    _count: { _all: true },
    _min: { verifieeAt: true },
  });
  return {
    nombre: l.reduce((n, x) => n + x._count._all, 0),
    apporteurs: l.length,
    plusAncien: l.reduce<Date | null>((min, x) => {
      const d = x._min.verifieeAt;
      return d && (!min || d < min) ? d : min;
    }, null),
  };
}

/** Vide les numéros antérieurs à la limite MONTRÉE à l'écran (vérifiée par l'action). Rend le nombre de lignes. */
export async function retirerNumerosAnciens(
  limite: Date,
  maintenant: Date = new Date(),
): Promise<number> {
  const r = await prisma.apporteurVerification.updateMany({
    where: anciens(limite),
    data: { siren: null, siret: null, effaceeAt: maintenant },
  });
  return r.count;
}
