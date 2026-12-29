// Un état d'avenant (réponse reçue, refusée, terminée, pas encore lisible) au dessin des maquettes jugées :
// le menu, un bandeau qui porte le titre et la phrase du code, le texte accepté replié, les retours. Serveur.
import type { ReactNode } from "react";

import { Bandeau, type FondBandeau } from "./Bandeau";
import { CadreMenu } from "./CadreMenu";
import { Repli } from "./Repli";
import { RetourBoutons } from "./RetourBoutons";

export function EtatAvenantV10({
  id,
  jeton,
  prenom,
  signeLe,
  fond,
  titre,
  ligne,
  pastille,
  dessin,
  relire,
  relireTitre = "Relire mon accord",
}: {
  id: string;
  jeton: string;
  prenom: string;
  signeLe?: Date | string | null;
  fond: FondBandeau;
  titre: string;
  ligne: string;
  pastille?: string;
  dessin: ReactNode;
  relire?: ReactNode;
  relireTitre?: string;
}) {
  return (
    <CadreMenu id={id} jeton={jeton} prenom={prenom} signeLe={signeLe} titre={titre}>
      <Bandeau fond={fond} titre={titre} dessin={dessin}>
        {pastille ? <span className="sb-pastille">{pastille}</span> : null}
        <p>{ligne}</p>
      </Bandeau>
      {relire ? <Repli titre={relireTitre}>{relire}</Repli> : null}
      <RetourBoutons id={id} jeton={jeton} />
    </CadreMenu>
  );
}
