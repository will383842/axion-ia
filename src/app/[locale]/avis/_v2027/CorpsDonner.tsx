import type { ReactNode } from "react";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { VisuelEtatJeton, type PublicJeton } from "./visuels-jeton";

/**
 * États terminaux d'une invitation (invalide, utilisée, révoquée, expirée) et merci, v2027 : une seule carte au
 * centre, un pictogramme propre à l'état (coche pour le merci, lien coupé sinon), le texte, sans formulaire.
 * Aucun lien, aucun JSON-LD, aucun fil d'Ariane : mêmes règles que la page à jeton. Feuille : `avis-jeton.css`.
 */
export function CorpsEtatJeton2027({
  etiquette,
  titre,
  texte,
  merci,
  genre = "client",
  children,
}: {
  etiquette: string;
  titre: string;
  texte: string;
  /** Vrai = « Merci pour votre avis ». */
  merci: boolean;
  genre?: PublicJeton;
  children?: ReactNode;
}) {
  return (
    <CadrePage2027 cle={genre === "collaborateur" ? "avis-collaborateur" : "avis-donner"}>
      <FeuillePage2027 cle="avis-jeton" />
      <section
        className={merci ? "avj avj-etat avj-etat--merci" : "avj avj-etat"}
        aria-labelledby="av-h1"
      >
        <div className="p27-in">
          <div className="avj-carte">
            <VisuelEtatJeton merci={merci} />
            <p className="avj-chip">{etiquette}</p>
            <Titre
              niveau={1}
              texte={merci ? { avant: "Merci pour ", accent: "votre avis" } : titre}
              id="av-h1"
            />
            <p className="avj-appui">{texte}</p>
            {children}
          </div>
        </div>
      </section>
    </CadrePage2027>
  );
}
