/**
 * Porte apporteur v2027 : la carte commune, le formulaire « retrouver mon espace » existant inchangé. Après l'envoi, le
 * bloc serveur « Pas de message ? » de l'espace (le même pour toute adresse : il ne dit jamais qui est du réseau).
 */
import { CartePorte2027 } from "@/components/pages-2027/portes/CartePorte2027";

import { LienEnvoye } from "../../[id]/[jeton]/_communs/LienEnvoye";
import { FormulaireRetrouver } from "../FormulaireRetrouver";
import "../retrouver.css";

import { AIDE, COURRIEL, DECONNECTE, H1, H1_DECONNECTE, KICK, PHRASE } from "./contenu-2027";

export function PorteApporteur2027({ deconnecte }: { deconnecte: boolean }) {
  return (
    <CartePorte2027
      cle="porte-apporteur"
      kick={KICK}
      titre={deconnecte ? H1_DECONNECTE : H1}
      phrase={PHRASE}
      alerte={deconnecte ? DECONNECTE : null}
      aide={
        <span data-retrouver="">
          {AIDE} <a href={`mailto:${COURRIEL}`}>{COURRIEL}</a>
        </span>
      }
    >
      <div data-retrouver="">
        <FormulaireRetrouver apresEnvoi={<LienEnvoye />} />
      </div>
    </CartePorte2027>
  );
}
