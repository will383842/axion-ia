"use client";
// use-client: la réussite ou le refus d'un geste de l'avenant s'écrit à côté des boutons, sans quitter la fiche.
// La zone reste montée quand la fiche se rafraîchit : la phrase ne disparaît pas avec le bouton qu'on vient d'utiliser.

import { createContext, useContext, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

import {
  ETAT_GESTE_INITIAL,
  TEXTES_GESTE_APPEL,
  type EtatGesteAppel,
} from "@/features/apporteurs-reseau/avenant-page/retour-geste-appel";

const Retour = createContext<(e: EtatGesteAppel) => void>(() => undefined);

export function ZoneGestesAppel({
  className,
  children,
  ...donnees
}: {
  className?: string;
  children: ReactNode;
  "data-bloc-avenant-appel"?: boolean;
}) {
  const [etat, poser] = useState<EtatGesteAppel>(ETAT_GESTE_INITIAL);
  return (
    <Retour.Provider value={poser}>
      <div className={className} {...donnees}>
        {children}
        {/* Deux zones fixes, toujours montées : le rôle ne change jamais avec le contenu. */}
        <p role="status" className="font-semibold" data-retour-avenant-appel={etat.etat}>
          {etat.etat === "ok" ? etat.message : null}
        </p>
        <p
          role="alert"
          className="font-semibold"
          data-retour-avenant-appel-refus={etat.etat === "refus"}
        >
          {etat.etat === "refus" ? etat.message : null}
        </p>
      </div>
    </Retour.Provider>
  );
}

/** Désactive les boutons du formulaire pendant l'envoi : un double clic n'envoie pas deux fois (et n'affiche pas un refus trompeur). */
function ContenuEnvoi({ children }: { children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <fieldset
      disabled={pending}
      className="m-0 contents border-0 p-0"
      data-envoi-en-cours={pending}
    >
      {children}
    </fieldset>
  );
}

export function FormulaireGesteAppel({
  action,
  className,
  children,
}: {
  action: (etat: EtatGesteAppel, fd: FormData) => Promise<EtatGesteAppel>;
  className?: string;
  children: ReactNode;
}) {
  const poser = useContext(Retour);
  return (
    <form
      className={className}
      action={async (fd) => {
        try {
          poser(await action(ETAT_GESTE_INITIAL, fd));
        } catch {
          // Coupure réseau ou panne : le message prévu, sans page d'erreur.
          poser({ etat: "refus", message: TEXTES_GESTE_APPEL.panne });
        }
      }}
    >
      <ContenuEnvoi>{children}</ContenuEnvoi>
    </form>
  );
}
