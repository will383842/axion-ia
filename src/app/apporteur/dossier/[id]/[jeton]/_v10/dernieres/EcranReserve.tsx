// L'écran « Réservé » au dessin des maquettes : la marque, un bandeau avec un cadenas, le texte du code et
// le retour à l'espace. Serveur.
import { Cadenas } from "../blocs/dessins";

import { Bandeau } from "./Bandeau";
import { CadreSeul } from "./CadreSeul";

export function EcranReserve({
  id,
  jeton,
  pastille,
  titre,
  ligne,
}: {
  id: string;
  jeton: string;
  pastille: string;
  titre: string;
  ligne: string;
}) {
  return (
    <CadreSeul>
      <Bandeau titre={titre} dessin={<Cadenas />}>
        <span className="sb-pastille">{pastille}</span>
        <p>{ligne}</p>
        <div className="sb-actions">
          <a
            href={`/apporteur/dossier/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}`}
            className="sb-bouton"
            data-ton="safran"
          >
            Retour à mon espace
          </a>
        </div>
      </Bandeau>
    </CadreSeul>
  );
}
