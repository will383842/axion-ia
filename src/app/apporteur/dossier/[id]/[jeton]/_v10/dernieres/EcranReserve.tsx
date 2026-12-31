// L'écran « Réservé » au dessin des maquettes : la marque, un bandeau avec un cadenas, le texte du code et
// une sortie : le retour à l'espace, ou « Retrouver mon espace » quand le lien n'ouvre aucun dossier
// (lien remplacé, inconnu, déconnexion : l'accueil de ce lien serait la même impasse). Serveur.
import { TEXTES_ACCES } from "../../_communs/textes-acces";
import { TEXTES_FIN_V10 } from "../textes-v10/fin";
import { Cadenas } from "../blocs/dessins";

import { Bandeau } from "./Bandeau";
import { CadreSeul } from "./CadreSeul";

export function EcranReserve({
  id,
  jeton,
  pastille,
  titre,
  ligne,
  lienMort = false,
  aide = false,
}: {
  id: string;
  jeton: string;
  pastille: string;
  titre: string;
  ligne: string;
  /** Le dossier ne s'ouvre pas par ce lien. */
  lienMort?: boolean;
  /** Accès limité : la page d'aide reste ouverte, elle est proposée en plus. */
  aide?: boolean;
}) {
  const espace = `/apporteur/dossier/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}`;
  return (
    <CadreSeul>
      <Bandeau titre={titre} dessin={<Cadenas />}>
        <span className="sb-pastille">{pastille}</span>
        <p>{ligne}</p>
        <div className="sb-actions">
          <a
            href={lienMort ? "/apporteur/dossier/retrouver" : espace}
            className="sb-bouton"
            data-ton="safran"
          >
            {lienMort ? TEXTES_ACCES.malForme.retrouver : "Retour à mon espace"}
          </a>
          {aide ? (
            <a href={`${espace}/aide?sujet=autre`} className="sb-bouton" data-ton="clair">
              {TEXTES_FIN_V10.aide}
            </a>
          ) : null}
        </div>
      </Bandeau>
    </CadreSeul>
  );
}
