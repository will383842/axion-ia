// Le cadre des dernières pages d'une personne sous contrat : le menu de l'espace. Serveur.
import type { ReactNode } from "react";

import { CadreBase } from "../CadreBase";

export function CadreMenu({
  id,
  jeton,
  prenom,
  signeLe,
  titre,
  children,
}: {
  id: string;
  jeton: string;
  prenom: string;
  signeLe?: Date | string | null | undefined;
  /** Le titre de la page (lu par le bandeau qui porte le `h1`). */
  titre: string;
  children: ReactNode;
}) {
  return (
    <CadreBase
      actif="documents"
      base={`/apporteur/dossier/${id}/${jeton}`}
      id={id}
      jeton={jeton}
      prenom={prenom}
      titre={titre}
      signeLe={signeLe ?? null}
      sansTitre
      sousOngletsParLaVue
    >
      <div data-page-b="" data-page-menu="" className="sb-pile">
        {children}
      </div>
    </CadreBase>
  );
}
