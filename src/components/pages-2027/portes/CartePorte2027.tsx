/**
 * Porte d'un espace connecté v2027 (formateur, apporteur) : UNE carte centrée, un titre, une phrase, le formulaire
 * existant tel quel (`children`), une ligne d'aide. SERVEUR, aucun JavaScript client ajouté (le formulaire garde le sien).
 * Pages d'entrée seulement : l'espace connecté n'est pas touché. CSS : `landings-portes.css`.
 */
import type { ReactNode } from "react";

import type { PageRefonte } from "@/lib/refonte/pages";

import { CadrePage2027 } from "../socle/CadrePage2027";
import { FeuillePage2027 } from "../socle/FeuillePages2027";
import { Titre } from "../socle/Titre";
import type { TexteAccent } from "../socle/texte";

export function CartePorte2027({
  cle,
  kick,
  titre,
  phrase,
  alerte,
  aide,
  children,
}: {
  cle: PageRefonte;
  kick: string;
  titre: TexteAccent;
  phrase: string;
  /** Message d'état au-dessus du formulaire (session expirée, lien invalide, déconnexion). */
  alerte?: string | null;
  aide: ReactNode;
  children: ReactNode;
}) {
  return (
    <CadrePage2027 cle={cle}>
      <FeuillePage2027 cle="landings-portes" />
      <main className="lp-porte">
        <div className="p27-in">
          <div className="lp-carte">
            <p className="lp-kick">{kick}</p>
            <Titre niveau={1} id="lp-h1" texte={titre} />
            <p className="lp-phrase">{phrase}</p>
            {alerte ? (
              <p role="status" className="lp-alerte">
                {alerte}
              </p>
            ) : null}
            {children}
            <p className="lp-aide">{aide}</p>
          </div>
        </div>
      </main>
    </CadrePage2027>
  );
}
