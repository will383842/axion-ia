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

/** Cachet rond, pur décor : aucun texte dans le dessin. */
function Cachet() {
  return (
    <svg className="aa-cachet" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <circle cx="100" cy="100" r="96" />
      <circle className="aa-cachet-r" cx="100" cy="100" r="80" />
      <path className="aa-cachet-t" d="M66 102l24 24 46-50" />
    </svg>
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
    <section className="aa-sec aa-sec--mocha aa-final" aria-labelledby="appel" data-appel-final="">
      <div className="p27-in aa-clot">
        <div>
          <Titre niveau={2} id="appel" texte={intertitre} accent={accent} />
          <p>{texte}</p>
          <Bouton depuis={depuis} clair />
        </div>
        <Cachet />
      </div>
    </section>
  );
}
