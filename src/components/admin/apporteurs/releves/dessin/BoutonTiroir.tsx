"use client";
// use-client: ouvre et ferme le tiroir (<dialog> modal) ; le contenu vient du serveur.
import { useState } from "react";

import { Tiroir } from "@/components/admin/ui/console/Tiroir";

/** Un bouton qui ouvre un tiroir. Le contenu reste monté : un retour de formulaire n'est pas perdu. */
export function BoutonTiroir({
  libelle,
  nom,
  titre,
  classe = "admin-button-secondary",
  children,
}: {
  libelle: string;
  /** Nom lu quand le texte visible ne dit pas pour qui. */
  nom?: string;
  titre: string;
  classe?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button
        type="button"
        className={classe}
        {...(nom ? { "aria-label": nom } : {})}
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
