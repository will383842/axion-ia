// « Anciens articles jamais publiés » : LECTURE seule. La sélection est celle du retrait lui-même.
// Base ou file de publication illisible : « indisponible », et rien ne peut être supprimé.

import "server-only";
import { prisma } from "@/lib/prisma";
import {
  listerCandidatsRetrait,
  type ListeRetrait,
} from "@/server/content-gen/publication/retrait-jamais-publies";
import {
  ACTION_JOURNAL_RETRAIT,
  PLAFOND_RETRAIT,
} from "@/server/content-gen/publication/retrait-marque";

export type Anciens =
  { readonly indisponible: true } | ({ readonly indisponible: false } & ListeRetrait);

export async function lireAnciensJamaisPublies(): Promise<Anciens> {
  try {
    return { indisponible: false, ...(await listerCandidatsRetrait(prisma)) };
  } catch (erreur) {
    console.error("[relire] anciens articles indisponibles", erreur);
    return { indisponible: true };
  }
}

const FENETRE_MESSAGE_MS = 10 * 60_000;

/**
 * Nombre à annoncer comme supprimé, d'après `?supprimes=` : seulement si le journal porte un retrait
 * de ce nombre, par cet utilisateur, dans les dix dernières minutes. Sinon 0.
 */
export async function lireRetraitConfirme(
  valeur: unknown,
  userId: string | undefined,
  maintenant: Date,
): Promise<number> {
  if (!userId || typeof valeur !== "string" || !/^[1-9]\d{0,2}$/.test(valeur)) return 0;
  const nombre = Number(valeur);
  if (nombre > PLAFOND_RETRAIT) return 0;
  try {
    const lignes = await prisma.activityLog.findMany({
      where: {
        adminUserId: userId,
        action: ACTION_JOURNAL_RETRAIT,
        createdAt: { gte: new Date(maintenant.getTime() - FENETRE_MESSAGE_MS) },
      },
      select: { changes: true },
    });
    return lignes.some((l) => (l.changes as { nombre?: unknown } | null)?.nombre === nombre)
      ? nombre
      : 0;
  } catch (erreur) {
    console.error("[relire] journal du retrait illisible", erreur);
    return 0;
  }
}
