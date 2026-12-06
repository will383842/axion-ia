/**
 * Chiffres d'UNE page de collaborateur sur 28 jours, pour la console seulement (fiche H1).
 * Une seule page à la fois, aucune comparaison, rien sur la réactivité du collaborateur.
 * Chaque source en échec : « indisponible ». L'interrupteur est lu avant tout appel externe.
 */
import { prisma } from "@/lib/prisma";
import { normaliserChemin } from "@/server/seo-pilotage/donnees/chemins";
import { interrupteurEquipeActif, CLES_EQUIPE } from "@/server/equipe/interrupteurs";

import { lireVisitesPage, type VisitesPage } from "./plausible-page";

export const JOURS_CHIFFRES = 28;

export type SourceGoogle =
  | { statut: "ok"; clics: number; impressions: number; position: string }
  | { statut: "indisponible" };
export type SourceDemandes = { statut: "ok"; total: number } | { statut: "indisponible" };

export interface ChiffresPage {
  visites: VisitesPage;
  google: SourceGoogle;
  demandes: SourceDemandes;
}

type Db = Pick<typeof prisma, "gscPageJour" | "teamMemberDemande">;

/** Position moyenne Google : `positionSum / impressions`, « x,x » ; « — » sans impression. */
export function positionMoyenne(positionSum: number, impressions: number): string {
  return impressions > 0 ? (positionSum / impressions).toFixed(1).replace(".", ",") : "—";
}

export async function lireChiffresPage(
  { memberId, slug }: { memberId: string; slug: string },
  opts: { maintenant?: Date; db?: Db; env?: Record<string, string | undefined> } = {},
): Promise<ChiffresPage | null> {
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.chiffresPage))) return null;
  const db = opts.db ?? prisma;
  const debut = new Date((opts.maintenant ?? new Date()).getTime() - JOURS_CHIFFRES * 86_400_000);
  const chemin = normaliserChemin(`/fr/equipe/${slug}`);
  if (!chemin)
    return {
      visites: { statut: "indisponible" },
      google: { statut: "indisponible" },
      demandes: { statut: "indisponible" },
    };

  const [visites, google, demandes] = await Promise.all([
    lireVisitesPage(`/fr/equipe/${slug}`, opts.env ?? process.env),
    (async (): Promise<SourceGoogle> => {
      try {
        const r = await db.gscPageJour.aggregate({
          where: { chemin, typeRecherche: "web", date: { gte: debut } },
          _sum: { clics: true, impressions: true, positionSum: true },
        });
        const impressions = r._sum.impressions ?? 0;
        return {
          statut: "ok",
          clics: r._sum.clics ?? 0,
          impressions,
          position: positionMoyenne(r._sum.positionSum ?? 0, impressions),
        };
      } catch {
        return { statut: "indisponible" };
      }
    })(),
    (async (): Promise<SourceDemandes> => {
      try {
        const total = await db.teamMemberDemande.count({
          where: { memberId, creeAt: { gte: debut } },
        });
        return { statut: "ok", total };
      } catch {
        return { statut: "indisponible" };
      }
    })(),
  ]);
  return { visites, google, demandes };
}
