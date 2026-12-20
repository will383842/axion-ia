/**
 * Encart de l'accueil : « Votre page sur le site ». Serveur pur, aucun JavaScript. Posé seulement quand
 * l'accord est proposable (`surLeSiteProposable` : interrupteur allumé, pas d'accord actif, pas de fiche) ;
 * il ne coche rien et ne recommande rien : il mène à l'écran où la personne choisit.
 */
import { TEXTES_SUR_LE_SITE as T } from "./textes";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

export function EncartSurLeSite({ base }: { base: string }) {
  return (
    <div data-encart="sur-le-site" className="mt-3">
      <h3 className="text-[18px] font-bold">{T.encartTitre}</h3>
      <p className="text-fg-soft mt-1 text-[16px]">{T.encartLigne}</p>
      <a href={`${base}/ma-page/sur-le-site`} className={`${LIEN} mt-1`}>
        {T.encartBouton}
      </a>
    </div>
  );
}
