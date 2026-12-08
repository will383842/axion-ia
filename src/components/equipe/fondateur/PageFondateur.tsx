/**
 * Page fondateur v8 (`/fr/equipe/williams`, gabarit FONDATEUR) — lot L3 du plan F1·F2·F3.
 *
 * Servie SEULEMENT quand l'interrupteur `equipe.page_fondateur_v2` est allumé (lu dans
 * `app/[locale]/equipe/[slug]/page.tsx`) ; éteint, la page actuelle ne change pas.
 * Tout est Server Component : aucun JS client propre à la page (FAQ en `<details>`).
 * Ordre de la maquette v8 validée : héros, bandes, offre, formations et Journée IA, équipe,
 * méthode, publics, fondateur, FAQ, contact.
 */

import { STYLE_TYPO, T_CORPS } from "@/components/recrutement/rejoindre/echelle";
import type { QrFondateur } from "@/content/equipe/fondateur-v8";
import type { ContenuFondateur } from "@/lib/equipe/fondateur/contenu-provisoire";
import { BandesFondateur, HerosFondateur } from "./HerosFondateur";
import { CeQueFaitAxion } from "./CeQueFaitAxion";
import { Offre } from "./Offre";
import { EquipeFondateur } from "./EquipeFondateur";
import { Methode } from "./Methode";
import { PourQui } from "./PourQui";
import { QuiEst } from "./QuiEst";
import { FaqFondateur } from "./FaqFondateur";
import { ContactFondateur } from "./ContactFondateur";

export interface PageFondateurProps {
  contenu: ContenuFondateur;
  faq: ReadonlyArray<QrFondateur>;
  /** ISO : date affichée « Mis à jour le » = `dateModified` du JSON-LD = `lastmod`. */
  dateModified: string;
}

export function PageFondateur({ contenu, faq, dateModified }: PageFondateurProps) {
  return (
    <div data-gabarit="fondateur" className={`${T_CORPS} leading-[1.6]`} style={STYLE_TYPO}>
      <HerosFondateur photoHeros={contenu.photoHeros} dateModified={dateModified} />
      <BandesFondateur />
      <CeQueFaitAxion />
      <Offre />
      <EquipeFondateur effectifs={contenu.effectifs} />
      <Methode />
      <PourQui cas={contenu.cas} />
      <QuiEst contenu={contenu} />
      <FaqFondateur faq={faq} />
      <ContactFondateur />
    </div>
  );
}
