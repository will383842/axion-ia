// Les avenants FACULTATIFS acceptés (table `team_page_avenants`), pour les retrouver dans « Mes
// documents ». « Relire » ouvre leur page, qui montre le texte accepté.
import { lireAvenantPage } from "@/features/apporteurs-reseau/avenant-page/depot";
import { VERSION_AVENANT_PAGE } from "@/features/apporteurs-reseau/avenant-page/texte";
import { VERSION_AVENANT_APPEL } from "@/features/apporteurs-reseau/avenant-page/texte-option-appel";
import { dateFrancaise } from "@/features/apporteurs-reseau/signature-regles";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { TEXTES_COMPTE_V10 as T } from "../textes-v10/compte";

export interface AvenantFacultatif {
  readonly cle: string;
  readonly titre: string;
  readonly accepteLe: string;
  /** `null` : sa page n'est pas ouverte (réglage éteint). */
  readonly href: string | null;
}

export async function lireAvenantsFacultatifs(
  apporteurId: string,
  espace: string,
): Promise<readonly AvenantFacultatif[]> {
  const sources = [
    { version: VERSION_AVENANT_PAGE, titre: T.avenants.facultatifPage, page: "/avenant-page" },
    { version: VERSION_AVENANT_APPEL, titre: T.avenants.facultatifAppel, page: "/avenant-appel" },
  ] as const;
  const sorties: AvenantFacultatif[] = [];
  for (const s of sources) {
    // Un confort : une lecture en échec n'empêche pas le reste de la page.
    try {
      const l = await lireAvenantPage(apporteurId, s.version);
      if (l?.statut !== "accepte" || !l.accepteAt) continue;
      const ouverte =
        s.version === VERSION_AVENANT_PAGE ||
        (await interrupteurEquipeActif(CLES_EQUIPE.avenantAppel).catch(() => false)) === true;
      sorties.push({
        cle: s.version,
        titre: s.titre,
        accepteLe: dateFrancaise(l.accepteAt),
        href: ouverte ? `${espace}${s.page}` : null,
      });
    } catch {
      continue;
    }
  }
  return sorties;
}
