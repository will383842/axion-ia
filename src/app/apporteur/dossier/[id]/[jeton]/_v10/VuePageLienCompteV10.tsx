// Les pages ouvertes depuis l'e-mail de changement de compte (confirmer, bloquer, lien mort, panne),
// au style B. Mêmes actions et mêmes textes que la page actuelle. SERVEUR ; le bouton est le formulaire
// commun `FormulaireLien`.
import type { ReactNode } from "react";

import { Coquille } from "../Coquille";
import { Bloc } from "./blocs/Bloc";
import { BlocTete } from "./blocs/BlocTete";
import { BoutonPrincipal } from "./blocs/BoutonPrincipal";
import { TEXTES_COMMUNS } from "../_communs/textes-communs";

export function VuePageLienCompteV10({
  titre,
  ligne,
  fin4,
  children,
  reessayer,
  aide,
}: {
  titre: string;
  ligne?: string;
  /** « 1234 » : la fin du nouveau compte, jamais l'IBAN entier. */
  fin4?: string;
  children?: ReactNode;
  /** Panne : l'adresse à rouvrir. */
  reessayer?: string;
  /** Une ligne sous le bouton. */
  aide?: string;
}) {
  return (
    <Coquille>
      <div data-cadre-v10="" data-lien-compte="">
        <main className="grid gap-3 [&_form_button]:rounded-full [&_p]:!text-[18px]">
          <BlocTete fond="encre" titre={titre}>
            {ligne ? (
              <p className="leading-relaxed">
                {ligne}
                {fin4 ? (
                  <>
                    {" "}
                    <span aria-hidden="true">••••</span> {fin4}
                  </>
                ) : null}
              </p>
            ) : null}
          </BlocTete>
          {children ? <Bloc>{children}</Bloc> : null}
          {aide ? <p>{aide}</p> : null}
          {reessayer ? (
            <BoutonPrincipal href={reessayer}>{TEXTES_COMMUNS.reessayer}</BoutonPrincipal>
          ) : null}
        </main>
      </div>
    </Coquille>
  );
}
