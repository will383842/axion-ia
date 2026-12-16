// Page fondateur v8 : une seule décision « servir ou non », lue par la page, ses métadonnées et le
// plan du site. Interrupteur `equipe.page_fondateur_v2` éteint (défaut, base absente, build stub)
// = `null` : l'appelant garde STRICTEMENT son comportement actuel.

import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import {
  FONDATEUR_V8_REVISION_DATE,
  faqFondateurV8,
  type QrFondateur,
} from "@/content/equipe/fondateur-v8";
import { WILLIAMS_REVISION_DATE } from "@/content/equipe/williams";
import { dateModifieeFondateur } from "@/lib/seo/fondateur-jsonld";
import { lireContenuFondateur, type ContenuFondateur } from "./contenu-provisoire";

export interface DonneesPageFondateur {
  contenu: ContenuFondateur;
  faq: ReadonlyArray<QrFondateur>;
  dateModified: string;
}

export interface DependancesPageFondateur {
  interrupteurActif?: () => Promise<boolean>;
  lireContenu?: typeof lireContenuFondateur;
}

export async function chargerPageFondateurV2(
  { financementPublic }: { financementPublic: boolean },
  deps: DependancesPageFondateur = {},
): Promise<DonneesPageFondateur | null> {
  const actif = await (
    deps.interrupteurActif ?? (() => interrupteurEquipeActif(CLES_EQUIPE.pageFondateurV2))
  )();
  if (!actif) return null;
  const { contenu, majLe } = await (deps.lireContenu ?? lireContenuFondateur)();
  return {
    contenu,
    faq: faqFondateurV8({ financementPublic }),
    dateModified: dateModifieeFondateur([
      WILLIAMS_REVISION_DATE,
      FONDATEUR_V8_REVISION_DATE,
      majLe,
    ]),
  };
}

/** `lastmod` du plan du site : la date de la page v2 si elle est servie, sinon la date de révision actuelle. */
export async function lastmodPageFondateur(deps: DependancesPageFondateur = {}): Promise<Date> {
  const v2 = await chargerPageFondateurV2({ financementPublic: false }, deps);
  return new Date(v2 ? v2.dateModified : WILLIAMS_REVISION_DATE);
}
