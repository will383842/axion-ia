/**
 * Page du fondateur (`/fr/equipe/williams`) : le gabarit d'un collaborateur homme, avec les
 * données de Williams (décision de Will du 08/12/2026, maquette `gabarit/v10b`).
 *
 * Servie SEULEMENT quand l'interrupteur `equipe.page_fondateur_v2` est allumé (lu dans
 * `app/[locale]/equipe/[slug]/page.tsx`) ; éteint, la page actuelle ne change pas. Server Component :
 * aucun JS client propre à la page. Le fil d'Ariane et le JSON-LD sont posés par la route.
 */

import { STYLE_TYPO, T_CORPS } from "@/components/recrutement/rejoindre/echelle";
import { FicheAvecPalette } from "@/components/equipe/FicheAvecPalette";
import { ProfilCollaborateur } from "@/components/equipe/ProfilCollaborateur";
import { fichePublique } from "@/lib/equipe";
import { ficheFondateurPourGabarit } from "@/lib/equipe/fondateur/fiche-fondateur";
import type { QrFondateur } from "@/content/equipe/fondateur-v8";
import type { ContenuFondateur } from "@/lib/equipe/fondateur/contenu-provisoire";

export interface PageFondateurProps {
  contenu: ContenuFondateur;
  faq: ReadonlyArray<QrFondateur>;
  /** ISO : date affichée « Mis à jour le » = `dateModified` du JSON-LD = `lastmod`. */
  dateModified: string;
}

export function PageFondateur({ contenu, faq, dateModified }: PageFondateurProps) {
  const { fiche, contenu: fiche2 } = ficheFondateurPourGabarit({ contenu, faq, dateModified });
  const publique = fichePublique(fiche);
  if (!publique) return null;
  return (
    // Échelle de texte du 08/12 (jetons `echelle.ts`) : le corps de la page en hérite.
    <div data-gabarit="collaborateur" className={`${T_CORPS} leading-[1.6]`} style={STYLE_TYPO}>
      <FicheAvecPalette palette="collaborateur">
        <ProfilCollaborateur fiche={publique} contenu={fiche2} />
      </FicheAvecPalette>
    </div>
  );
}
