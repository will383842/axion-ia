"use client";
// use-client: contexte lu par les composants clients de « E-mails à valider ».
import { createContext, useContext } from "react";

/** Sans fournisseur : refus. La mise en page de l'écran donne la valeur du rôle. */
const Contexte = createContext(false);

export function DroitsPiecesEmails({
  peutOuvrirPdf,
  children,
}: {
  peutOuvrirPdf: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  return <Contexte.Provider value={peutOuvrirPdf}>{children}</Contexte.Provider>;
}

export function usePeutOuvrirPdf(): boolean {
  return useContext(Contexte);
}
