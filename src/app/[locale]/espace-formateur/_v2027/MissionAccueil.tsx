/**
 * Espace formateur v2027, UNE mission ouverte depuis l'accueil (`?mission=<id>`). Idée visuelle : LE COUPON, un talon
 * mocha perforé qui tient la fiche de la mission, sur papier. SERVEUR, aucun JavaScript client. Habillage seulement :
 * la lecture, les formulaires et les actions sont ceux de `VueMission`, rendu tel quel en enfant (c'est la page qui le
 * passe, la vue ne lit rien).
 */
import type { ReactNode } from "react";

import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

import { Vue } from "./commun";
import { Picto } from "./pictos";

export function MissionAccueil2027({ children }: { children: ReactNode }) {
  return (
    <Vue feuille="formateur-mission-accueil" classe="fq">
      {/* La proposition en six lignes garde l'habillage du lot A (`.efa`), comme sur la page du lien. */}
      <FeuillePage2027 cle="espace-formateur-a" />
      <div className="fq-coupon">
        <div className="fq-talon" aria-hidden="true">
          <span className="fq-rond">
            <Picto nom="boussole" />
          </span>
          <span className="fq-mot">Mission</span>
        </div>
        <div className="fq-corps efa">{children}</div>
      </div>
    </Vue>
  );
}
