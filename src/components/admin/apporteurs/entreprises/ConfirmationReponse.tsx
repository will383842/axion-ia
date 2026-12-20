"use client";
// use-client: la confirmation vit au niveau de la page, donc survit au retrait de la carte.

// Quand une réponse est envoyée, l'action rafraîchit la liste et la carte quitte l'onglet « À traiter » :
// un message écrit DANS la carte disparaîtrait avec elle. Le fournisseur garde le dernier message,
// la zone `role="status"` (toujours présente, vide au départ) l'affiche au-dessus de la liste.
// Changer d'onglet (`onglet`) remet le message à zéro. Le fournisseur porte la boîte de la page.

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

type Confirmation = { annoncer: (texte: string) => void; texte: string };

const Contexte = createContext<Confirmation | null>(null);

export function FournisseurConfirmation({
  onglet,
  className,
  children,
}: {
  onglet: string;
  className?: string;
  children: ReactNode;
}) {
  const [texte, setTexte] = useState("");
  const [ongletVu, setOngletVu] = useState(onglet);
  if (ongletVu !== onglet) {
    setOngletVu(onglet);
    setTexte("");
  }
  const valeur = useMemo<Confirmation>(() => ({ annoncer: setTexte, texte }), [texte]);
  return (
    <Contexte.Provider value={valeur}>
      <div className={className}>{children}</div>
    </Contexte.Provider>
  );
}

/** `null` hors fournisseur (tests isolés) : le composant garde alors son affichage dans la carte. */
export function useConfirmation(): Confirmation | null {
  return useContext(Contexte);
}

export function ZoneConfirmation() {
  const c = useContext(Contexte);
  return (
    <p role="status" className="text-[color:var(--color-admin-success)] empty:sr-only">
      {c?.texte ?? ""}
    </p>
  );
}
