import type { DossierVue } from "@/features/apporteurs-reseau/donnees";

import { EspaceCadre } from "../../EspaceCadre";
import { retirerMaPageAction } from "../../ma-page/actions-v2";
import { TEXTES_MA_PAGE_V2 as T } from "../../ma-page/textes-v2";
import { Bloc } from "../blocs/Bloc";
import { BOUTON_BRIQUE, BOUTON_CLAIR } from "./boutons";

/** « Retirer ma page web ? » au style B. Le texte et le bouton sont choisis par la page, comme dans l'espace actuel. */
export function VueRetraitV10({
  dossier,
  jeton,
  texte,
  confirmer,
}: {
  dossier: Pick<DossierVue, "id" | "prenom"> & { signeParSocieteAt?: Date | null };
  jeton: string;
  texte: string;
  confirmer: string;
}) {
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  return (
    <EspaceCadre
      actif="mapage"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.retrait.titre}
    >
      <div className="mt-5 max-w-[640px]">
        <Bloc fond="peche">
          <p className="leading-relaxed">{texte}</p>
          <form action={retirerMaPageAction}>
            <input type="hidden" name="id" value={dossier.id} />
            <input type="hidden" name="jeton" value={jeton} />
            <button type="submit" className={BOUTON_BRIQUE}>
              {confirmer}
            </button>
          </form>
          <a href={`${base}/ma-page`} className={BOUTON_CLAIR}>
            {T.retrait.non}
          </a>
        </Bloc>
      </div>
    </EspaceCadre>
  );
}
