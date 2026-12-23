/**
 * Règle « appel réel » : passage planifié du rappel avant la fin de l'offre (A2).
 *
 * Éteint avec `equipe.e_mails_demande_appel` : sans lui, le passage sort avant toute requête. Allumé, il cherche les
 * offres du régime `appel_v4` encore ouvertes (ni prises, ni reprises) qui se terminent dans les deux heures, chez les
 * seuls apporteurs qui ont coché le rappel, et laisse `emettreRappelOffre` décider (heure du rappel, déjà envoyé ou garé
 * en corbeille : aucun doublon). Lecture par pages : beaucoup d'offres finissent à la même heure, et celles déjà
 * rappelées restent dans la sélection ; un plafond unique en oublierait.
 * Sans `server-only` : tourne dans le worker. Jamais bloquant.
 */
import { prisma } from "@/lib/prisma";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { apporteursAvecRappel } from "./rappel-garde";
import { emailsSuiviAllumes, emettreRappelOffre, REGIME_APPEL } from "./emetteurs-appel";

const LOT = 50;
/** Garde-fou : 20 pages de 50 offres par passage. */
const PAGES_MAX = 20;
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
  const abonnes = await apporteursAvecRappel();
  if (abonnes.length === 0) return res;
  let curseur: string | null = null;
  for (let page = 0; page < PAGES_MAX; page += 1) {
    let ids: { id: string }[];
    try {
      ids = await prisma.teamMemberDemande.findMany({
        where: {
          regime: REGIME_APPEL,
          apporteurId: { in: abonnes },
          appelEtat: null,
          appelPrisAt: null,
          repriseAt: null,
          gardeJusquAt: { gt: maintenant, lte: new Date(maintenant.getTime() + HORIZON_MS) },
          // Pages par identifiant : une offre prise entre deux pages ne décale pas la suite.
          ...(curseur === null ? {} : { id: { gt: curseur } }),
        },
        orderBy: { id: "asc" },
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
    if (ids.length < LOT) return res;
    curseur = ids[ids.length - 1]!.id;
  }
  return res;
}
