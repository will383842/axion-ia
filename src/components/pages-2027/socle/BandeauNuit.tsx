import type { ReactNode } from "react";
import type { TexteAccent } from "./texte";
import { Titre } from "./Titre";

/** Scène de nuit de l'accueil (maquette 14, direction A) : une seule source pour toutes les pages v2027. */
const NUIT_TELEPHONE = "/refonte/pages/accueil/visuels/dir-a/nuit-m.svg";
const NUIT_ORDINATEUR = "/refonte/pages/accueil/visuels/dir-a/nuit-d.svg";

/**
 * Bandeau d'appel final des pages v2027 (maquettes 14 accueil, 17 Journée IA, 23 tarifs) : fond encre, titre safran
 * avec un mot d'accent, actions, puis la scène de nuit illustrée en pleine largeur (décorative, `alt=""`).
 * Composant serveur, sans JavaScript. CSS : `socle-2027.css` (`.p27-nuit`).
 */
export function BandeauNuit({
  id = "appel-final",
  etiquette = "t-final",
  titre,
  appui,
  visuel,
  classe,
  children,
}: {
  id?: string;
  etiquette?: string;
  titre: TexteAccent;
  appui?: ReactNode;
  /** Illustration à droite du texte, ordinateur seulement (décorative). */
  visuel?: ReactNode;
  /** Classe de plus sur la section (variante propre à une page). */
  classe?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={etiquette}
      className={classe ? `p27-nuit ${classe}` : "p27-nuit"}
    >
      <div className={visuel ? "p27-in p27-nuit-in p27-nuit-in--vis" : "p27-in p27-nuit-in"}>
        <div className="p27-nuit-t">
          <Titre niveau={2} id={etiquette} large texte={titre} />
          {appui ? <p className="p27-nuit-st">{appui}</p> : null}
          <div className="p27-nuit-act">{children}</div>
        </div>
        {visuel ? (
          <div className="p27-nuit-vis" aria-hidden="true">
            {visuel}
          </div>
        ) : null}
      </div>
      <picture>
        <source media="(max-width:767px)" srcSet={NUIT_TELEPHONE} width="390" height="200" />
        <img
          className="p27-nuit-fen"
          src={NUIT_ORDINATEUR}
          alt=""
          width="1440"
          height="300"
          loading="lazy"
          decoding="async"
        />
      </picture>
    </section>
  );
}
