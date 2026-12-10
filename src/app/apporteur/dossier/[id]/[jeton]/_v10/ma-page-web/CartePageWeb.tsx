// Entrée « Ma page web » (sous-titre « pour booster votre visibilité ») avec le libellé de l'état. Serveur.
import type { EtatPageWeb } from "@/server/equipe/chef/etat-page-web";

import { Carte } from "../blocs/Carte";
import { LIBELLES_ETAT_PAGE_WEB, TEXTES_PAGE_WEB as T } from "../textes-v10/page-web";

export function CartePageWeb({ base, etatPage }: { base: string; etatPage: EtatPageWeb }) {
  return (
    <Carte>
      <a
        href={`${base}/ma-page`}
        className="focus-visible:outline-terracotta flex min-h-[56px] flex-col justify-center gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
      >
        <span className="text-[20px] font-bold">{T.titre}</span>
        <span className="text-fg-soft text-[18px]">{T.sousTitre}</span>
        <span data-etat-page={etatPage} className="text-mocha text-[18px] font-semibold">
          {LIBELLES_ETAT_PAGE_WEB[etatPage]}
        </span>
      </a>
    </Carte>
  );
}
