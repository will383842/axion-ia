/**
 * Lecture des interrupteurs des demandes d'avis automatiques (lot L8).
 *
 * Règle : tout ce qui n'est pas un « oui » net est un NON. Clé absente, valeur illisible, erreur de
 * base, base `stub.invalid` (build) ⇒ éteint. Une erreur de base ne doit jamais ALLUMER des envois.
 *
 * Valeurs : `…actif` = `true` (booléen JSON) ; `…depuis` = date ISO. Sans date `depuis` valide, le
 * canal est considéré éteint (aucune demande rétroactive : la date est la borne). Posée par la
 * console à l'allumage (lot L9/L10) ; ce module ne fait que LIRE.
 */

import {
  CLE_DEMANDES_CLIENTS_ACTIF,
  CLE_DEMANDES_CLIENTS_DEPUIS,
  CLE_DEMANDES_COLLABORATEURS_ACTIF,
  CLE_DEMANDES_COLLABORATEURS_DEPUIS,
} from "@/lib/reviews/demandes-avis";

export interface CanalDemandes {
  actif: boolean;
  /** Borne de non-rétroactivité ; `null` quand le canal est éteint. */
  depuis: Date | null;
}
export interface InterrupteursDemandes {
  collaborateurs: CanalDemandes;
  clients: CanalDemandes;
}

export const TOUT_ETEINT: InterrupteursDemandes = {
  collaborateurs: { actif: false, depuis: null },
  clients: { actif: false, depuis: null },
};

export interface LectureReglages {
  siteSetting: {
    findMany(args: {
      where: { key: { in: string[] } };
      select: { key: true; value: true };
    }): Promise<Array<{ key: string; value: unknown }>>;
  };
}

function canal(actif: unknown, depuis: unknown): CanalDemandes {
  if (actif !== true) return { actif: false, depuis: null };
  const d = typeof depuis === "string" ? new Date(depuis) : null;
  if (!d || Number.isNaN(d.getTime())) return { actif: false, depuis: null };
  return { actif: true, depuis: d };
}

/** Lit les quatre clés en un seul aller-retour. Jamais d'exception : tout échec ⇒ tout éteint. */
export async function lireInterrupteursDemandes(
  db?: LectureReglages,
): Promise<InterrupteursDemandes> {
  try {
    if (process.env.DATABASE_URL?.includes("stub.invalid")) return TOUT_ETEINT;
    const base = db ?? ((await import("@/lib/prisma")).prisma as unknown as LectureReglages);
    const lignes = await base.siteSetting.findMany({
      where: {
        key: {
          in: [
            CLE_DEMANDES_COLLABORATEURS_ACTIF,
            CLE_DEMANDES_COLLABORATEURS_DEPUIS,
            CLE_DEMANDES_CLIENTS_ACTIF,
            CLE_DEMANDES_CLIENTS_DEPUIS,
          ],
        },
      },
      select: { key: true, value: true },
    });
    const v = new Map(lignes.map((l) => [l.key, l.value]));
    return {
      collaborateurs: canal(
        v.get(CLE_DEMANDES_COLLABORATEURS_ACTIF),
        v.get(CLE_DEMANDES_COLLABORATEURS_DEPUIS),
      ),
      clients: canal(v.get(CLE_DEMANDES_CLIENTS_ACTIF), v.get(CLE_DEMANDES_CLIENTS_DEPUIS)),
    };
  } catch {
    return TOUT_ETEINT;
  }
}
