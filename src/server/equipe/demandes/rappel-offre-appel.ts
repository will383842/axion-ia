/**
 * Règle « appel réel » : passage planifié du rappel avant la fin de l'offre (A2).
 *
 * Éteint avec `equipe.e_mails_demande_appel` : sans lui, le passage sort avant toute requête. Allumé, il cherche les
 * offres du régime `appel_v4` encore ouvertes (ni prises, ni reprises) qui se terminent dans les deux heures, et
 * laisse `emettreRappelOffre` décider (choix de l'apporteur, heure du rappel, `jobId` stable : aucun doublon).
 * Sans `server-only` : tourne dans le worker. Jamais bloquant.
 */
import { prisma } from "@/lib/prisma";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { emailsSuiviAllumes, emettreRappelOffre, REGIME_APPEL } from "./emetteurs-appel";

const LOT = 50;
const HORIZON_MS = 2 * 3_600_000;

export interface ResultatRappelsOffre {
  mis: number;
  echecs: Error[];
}

export async function passerRappelsOffreAppel(
  maintenant: Date = new Date(),
): Promise<ResultatRappelsOffre> {
  const res: ResultatRappelsOffre = { mis: 0, echecs: [] };
  if (!(await emailsSuiviAllumes())) return res;
  let ids: { id: string }[];
  try {
    ids = await prisma.teamMemberDemande.findMany({
      where: {
        regime: REGIME_APPEL,
        apporteurId: { not: null },
        appelEtat: null,
        appelPrisAt: null,
        repriseAt: null,
        gardeJusquAt: { gt: maintenant, lte: new Date(maintenant.getTime() + HORIZON_MS) },
      },
      orderBy: { gardeJusquAt: "asc" },
      take: LOT,
      select: { id: true },
    });
  } catch (e) {
    const n = new Error("[rappel-offre-appel] lecture impossible");
    n.name = nomErreurNeutre(e);
    res.echecs.push(n);
    return res;
  }
  for (const { id } of ids) {
    try {
      if ((await emettreRappelOffre(id, maintenant)) === "mis-en-file") res.mis += 1;
    } catch (e) {
      const n = new Error("[rappel-offre-appel] émission impossible");
      n.name = nomErreurNeutre(e);
      res.echecs.push(n);
    }
  }
  return res;
}
