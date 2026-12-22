/**
 * Mise en deux zones des pages à formulaire de candidature v2027 : à gauche le titre, le visuel propre à la page et
 * quelques repères ; à droite la « feuille » qui porte le formulaire EXISTANT (même composant, mêmes props, même envoi).
 * Au téléphone, composition à part : titre et visuel côte à côte, repères en ligne, puis le formulaire tout de suite.
 * Serveur, aucun JavaScript. CSS : `public/refonte/pages/candidature-formulaire.css` + la feuille de la page.
 */
import type { ReactNode } from "react";

import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

import { Picto, type NomPicto } from "./pictos";

export interface Repere {
  picto: NomPicto;
  texte: string;
}

export function ZoneFormulaire({
  classe,
  ariane,
  surtitre,
  h1,
  appui,
  visuel,
  reperes = [],
  titreFeuille,
  children,
}: {
  /** Classe propre à la page (fond, visuel) : `cpo`, `csp`, `cco`… */
  classe: string;
  /** Fil d'Ariane déjà rendu (`FilAriane`), passé par la page : ce composant n'importe pas `next/link`, pour ne pas
   *  l'ajouter au JavaScript des pages qui n'ont pas de fil (lien personnel). */
  ariane?: ReactNode;
  surtitre?: string;
  h1: TexteAccent;
  appui?: ReactNode;
  visuel: ReactNode;
  reperes?: ReadonlyArray<Repere>;
  /** Nom accessible de la zone du formulaire. */
  titreFeuille: string;
  children: ReactNode;
}) {
  return (
    <section className={`cfo-zone ${classe}`} aria-labelledby="cfo-h1">
      <div className="p27-in">
        {ariane}
        <div className="cfo-g">
          <div className="cfo-t">
            {surtitre ? <p className="cfo-kick">{surtitre}</p> : null}
            <div className="cfo-tete">
              <Titre niveau={1} id="cfo-h1" texte={h1} />
              <figure className="cfo-fig">{visuel}</figure>
            </div>
            {appui ? <div className="cfo-appui">{appui}</div> : null}
            {reperes.length > 0 ? (
              <ul className="cfo-reperes">
                {reperes.map((r) => (
                  <li key={r.texte}>
                    <Picto nom={r.picto} />
                    {r.texte}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="cfo-feuille" id="formulaire" role="region" aria-label={titreFeuille}>
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}
