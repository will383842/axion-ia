import { STATUTS_PARCOURS_PROVISOIRE } from "@/features/apporteurs-reseau/page-provisoire-regles";
import { prisma } from "@/lib/prisma";

import { cheminsZoneCollaborateur } from "./zone";

export interface CheminsPagesProvisoires {
  /** `/fr/equipe`, `/fr`, puis chaque page provisoire en ligne, puis les pages de sa zone. */
  readonly chemins: string[];
  /** Nombre de pages provisoires en ligne trouvées. */
  readonly nombre: number;
  /** `false` si la liste n'a pas pu être lue : seuls `/fr/equipe` et `/fr` sont alors rendus. */
  readonly listeLisible: boolean;
}

/**
 * Chemins à revalider quand une page provisoire apparaît ou disparaît (interrupteur `equipe.page_provisoire`
 * ou `equipe.provisoire_sur_carte`). Source unique : la commande du pilote (hors Next) et la bascule de la
 * console (dans Next) la partagent, chacune revalide ensuite à sa façon. Ne lève jamais.
 */
export async function cheminsPagesProvisoires(): Promise<CheminsPagesProvisoires> {
  let membres: Array<{
    slug: string;
    departmentCode: string | null;
    citySlug: string | null;
    afficherVille: boolean;
  }> = [];
  let listeLisible = true;
  try {
    membres = await prisma.teamMember.findMany({
      where: {
        category: "apporteur",
        provisoireEnLigneAt: { not: null },
        status: { in: [...STATUTS_PARCOURS_PROVISOIRE] },
      },
      select: { slug: true, departmentCode: true, citySlug: true, afficherVille: true },
      take: 2000,
    });
  } catch {
    listeLisible = false;
  }
  return {
    chemins: [
      "/fr/equipe",
      "/fr",
      ...membres.map((m) => `/fr/equipe/${m.slug}`),
      ...membres.flatMap((m) => cheminsZoneCollaborateur(m)),
    ],
    nombre: membres.length,
    listeLisible,
  };
}
