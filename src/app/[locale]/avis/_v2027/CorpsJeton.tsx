import type { ReactNode } from "react";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { VISUELS_JETON, type PublicJeton } from "./visuels-jeton";

/** Les trois temps d'un avis, en pictogrammes : aucun chiffre, aucune promesse de délai. */
const ETAPES: ReadonlyArray<{ t: string; trait: string }> = [
  {
    t: "Votre note",
    trait: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.7l5.9-.9z",
  },
  { t: "Votre expérience", trait: "M4 5h16v11H9l-5 4z" },
  { t: "Relu, puis publié", trait: "M4 12.5l5 5L20 6.5" },
];

/**
 * Coquille des deux pages à jeton (client, collaborateur) v2027. Idée visuelle : une feuille d'avis à remplir. À
 * l'ordinateur, le titre et les trois temps restent à gauche pendant que le formulaire défile à droite ; au
 * téléphone, le titre tient en quelques lignes et le formulaire commence dans le premier écran.
 * Un seul bloc, pas de lien vers l'extérieur, pas de JSON-LD, pas de fil d'Ariane (le fil serait une donnée de plus
 * à l'adresse). Les formulaires sont ceux des pages actuelles, passés en enfant, INCHANGÉS. Feuille : `avis-jeton.css`.
 */
export function CorpsJeton2027({
  etiquette,
  titre,
  intro,
  introTel,
  genre = "client",
  children,
}: {
  etiquette: string;
  titre: TexteAccent;
  intro: string;
  introTel?: string;
  /** Qui donne son avis : choisit le visuel et la clé de la page. */
  genre?: PublicJeton;
  children?: ReactNode;
}) {
  return (
    <CadrePage2027 cle={genre === "collaborateur" ? "avis-collaborateur" : "avis-donner"}>
      <FeuillePage2027 cle="avis-jeton" />
      <section className={`avj avj--${genre}`} aria-labelledby="av-h1">
        <div className="p27-in avj-g">
          <div className="avj-t">
            <div className="avj-tete">
              <div>
                <p className="avj-chip">{etiquette}</p>
                <Titre niveau={1} texte={titre} id="av-h1" />
              </div>
              <figure className="avj-vis" aria-hidden="true">
                {VISUELS_JETON[genre]}
              </figure>
            </div>
            <p className="avj-appui">
              {introTel ? (
                <>
                  <span className="avj-pc">{intro}</span>
                  <span className="avj-tel">{introTel}</span>
                </>
              ) : (
                intro
              )}
            </p>
            <ol className="avj-etapes">
              {ETAPES.map((e, i) => (
                <li key={e.t}>
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d={e.trait} />
                  </svg>
                  <span>
                    <b>{i + 1}</b> {e.t}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          {children ? <div className="avj-form">{children}</div> : null}
        </div>
      </section>
    </CadrePage2027>
  );
}
