import type { ReactNode } from "react";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { EtatInvitation } from "@/server/reviews/invitation-lecture";
import { VisuelEtatJeton, type PublicJeton } from "./visuels-jeton";

/** Lien à refaire : la personne a besoin de nous écrire. */
const A_REFAIRE: ReadonlyArray<EtatInvitation> = ["invalide", "expiree"];

/**
 * États terminaux d'une invitation (invalide, utilisée, révoquée, expirée) et merci, v2027 : une seule carte au
 * centre, un pictogramme propre à l'état (coche pour le merci et l'avis déjà donné, lien coupé sinon), le texte, sans formulaire.
 * Un seul lien, interne, vers la page de contact, quand le lien est à refaire (invalide, expiré) : balise simple, la
 * page suivante se charge en entier et ne reçoit pas l'adresse à jeton. Aucun JSON-LD, aucun fil d'Ariane. Feuille : `avis-jeton.css`.
 */
export function CorpsEtatJeton2027({
  etiquette,
  etat,
  titre,
  texte,
  merci,
  genre = "client",
  children,
}: {
  etiquette: string;
  etat: EtatInvitation;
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
            <VisuelEtatJeton recu={merci || etat === "utilisee"} />
            <p className="avj-chip">{etiquette}</p>
            <Titre
              niveau={1}
              texte={merci ? { avant: "Merci pour ", accent: "votre avis" } : titre}
              id="av-h1"
            />
            <p className="avj-appui">{texte}</p>
            {A_REFAIRE.includes(etat) ? (
              // eslint-disable-next-line @next/next/no-html-link-for-pages
              <a className="p27-btn" href="/fr/contact">
                Nous écrire
              </a>
            ) : null}
            {children}
          </div>
        </div>
      </section>
    </CadrePage2027>
  );
}
