/** Le bouton de rendez-vous et l'encadré de fin. */
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";

import { hrefAppel } from "../liens";
import { Titre } from "./Titre";

export const LIBELLE_BOUTON = "Je veux devenir apporteur d'affaires";

export function Bouton({ depuis, clair = false }: { depuis: string; clair?: boolean }) {
  return (
    <a className={clair ? "aa-btn aa-btn--clair" : "aa-btn"} href={hrefAppel(depuis)}>
      {LIBELLE_BOUTON}
      <PictoTrait nom="fleche" classe="aa-ic" />
    </a>
  );
}

export function Appel({
  intertitre,
  accent,
  texte,
  depuis,
}: {
  intertitre: string;
  accent?: string | undefined;
  texte: string;
  depuis: string;
}) {
  return (
    <section className="aa-sec aa-sec--mocha" aria-labelledby="appel" data-appel-final="">
      <div className="p27-in aa-clot">
        <div>
          <Titre niveau={2} id="appel" texte={intertitre} accent={accent} />
          <p>{texte}</p>
        </div>
        <Bouton depuis={depuis} clair />
      </div>
    </section>
  );
}
