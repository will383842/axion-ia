/**
 * Quel parcours d'accord montrer à cet apporteur : v3 (agents IA, Axion-IA.com vérifie avant la mise en ligne) ou v2
 * (aperçu à valider par la personne). Règle : une phrase ne dépend jamais de l'interrupteur seul, car l'accord signé
 * fait foi.
 *  - fiche à l'accord v3 : v3 ;
 *  - fiche à l'accord v2 déjà avancée (aperçu, à valider, en ligne) : v2 (son accord parle encore d'un aperçu) ;
 *  - tout le reste (aucune fiche, brouillon, ancienne version, retirée) : v3 si `equipe.accord_v3` est allumé.
 */
import { prisma } from "@/lib/prisma";
import { interrupteurEquipeActif, CLES_EQUIPE } from "@/server/equipe/interrupteurs";

import { aAccordPageV2, aAccordPageV3 } from "./page-equipe-regles";

const STATUTS_V2_AVANCES: readonly string[] = ["en_apercu", "a_valider", "publie"];

export function parcoursAccordV3({
  fiche,
  interrupteur,
}: {
  fiche: { publicationConsentVersion: string | null; status: string } | null;
  interrupteur: boolean;
}): boolean {
  if (fiche && aAccordPageV3(fiche)) return true;
  if (fiche && aAccordPageV2(fiche) && STATUTS_V2_AVANCES.includes(fiche.status)) return false;
  return interrupteur;
}

export async function accordV3PourApporteur(apporteurId: string): Promise<boolean> {
  const [fiche, interrupteur] = await Promise.all([
    prisma.teamMember
      .findUnique({
        where: { apporteurReseauId: apporteurId },
        select: { publicationConsentVersion: true, status: true },
      })
      .catch(() => null),
    interrupteurEquipeActif(CLES_EQUIPE.accordV3),
  ]);
  return parcoursAccordV3({ fiche, interrupteur });
}
