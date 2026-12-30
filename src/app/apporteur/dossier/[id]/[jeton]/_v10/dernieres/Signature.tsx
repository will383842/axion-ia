// La signature au dessin des maquettes : le bandeau du contrat et l'écran « signé ». Rendus par le SERVEUR,
// puis posés par le parcours (client) : mots du code, aucun geste.
import { TEXTES } from "../../textes";
import { Bouclier, Contrat } from "../blocs/dessins";

import { Bandeau } from "./Bandeau";

export function signatureNouvelle(id: string, jeton: string) {
  return {
    contrat: (
      <div className="mb-3">
        <Bandeau id="contrat-titre" titre={TEXTES.contratTitre} dessin={<Contrat />} />
      </div>
    ),
    signe: (
      <div className="sb-pile">
        <Bandeau fond="vert" titre={TEXTES.merciTitre} dessin={<Bouclier />}>
          <p>{TEXTES.merciLigne}</p>
        </Bandeau>
        <section className="sb-bloc" data-fond="blanc">
          <h2 className="font-extrabold">{TEXTES.ensuiteTitre}</h2>
          <ol className="list-decimal space-y-1 pl-6">
            {TEXTES.ensuite.map((ligne) => (
              <li key={ligne}>{ligne}</li>
            ))}
          </ol>
          <a
            href={`/apporteur/dossier/${id}/${jeton}/documents`}
            className="sb-bouton"
            data-ton="brique"
          >
            {TEXTES.mesDocuments}
          </a>
          <p>{TEXTES.fermer}</p>
        </section>
      </div>
    ),
  };
}
