"use client";
// use-client: ouvre et ferme le panneau latéral (`Tiroir` du socle).

import { useState } from "react";

import { Tiroir } from "@/components/admin/ui/console";

/** Un bouton qui ouvre son panneau. Le contenu (formulaire) vient du serveur, inchangé. */
export function BoutonTiroir({
  libelle,
  titre,
  classe = "admin-button-secondary",
  children,
}: {
  libelle: string;
  titre: string;
  classe?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`${classe} min-h-[46px]`}
        aria-haspopup="dialog"
        onClick={() => setOuvert(true)}
      >
        {libelle}
      </button>
      <Tiroir titre={titre} ouvert={ouvert} fermer={() => setOuvert(false)}>
        {children}
      </Tiroir>
    </>
  );
}
