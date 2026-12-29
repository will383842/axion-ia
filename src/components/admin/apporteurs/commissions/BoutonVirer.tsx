"use client";
// use-client: ouvre le panneau « Virer » (dialog), dont le contenu est rendu par le serveur.

import { useState } from "react";

import { Tiroir } from "@/components/admin/ui/console/Tiroir";

export function BoutonVirer({
  nom,
  titre,
  principal,
  libelle = "Virer",
  children,
}: {
  /** Nom lu du bouton (montant et personne). */
  nom: string;
  titre: React.ReactNode;
  /** La première personne à virer : bouton plein. */
  principal: boolean;
  libelle?: string | undefined;
  /** RIB, copies et formulaire « Virement fait », inchangés. */
  children: React.ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={nom}
        onClick={() => setOuvert(true)}
        className={`${principal ? "admin-button" : "admin-button-secondary"} min-h-[48px] w-full`}
      >
        {libelle}
      </button>
      <Tiroir titre={titre} ouvert={ouvert} fermer={() => setOuvert(false)}>
        <div className="flex flex-col gap-[var(--space-admin-3)]">{children}</div>
      </Tiroir>
    </>
  );
}
