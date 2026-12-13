"use client";
// use-client: l'effacement des brouillons lit `localStorage`, ce qui n'existe que dans le navigateur.
// DashboardV2 est un composant serveur : il ne peut pas poser lui-même ce `onSubmit`.

import { effacerTousLesBrouillons } from "@/components/admin/contacts/brouillon-reponse";

interface Props {
  readonly logoutAction: () => Promise<void> | void;
}

/** Bouton « Déconnexion » : efface les brouillons de réponse du navigateur, puis déconnecte. */
export function BoutonDeconnexion({ logoutAction }: Props): React.ReactElement {
  return (
    <form action={logoutAction} onSubmit={effacerTousLesBrouillons}>
      <button type="submit" className="admin-button-ghost">
        Déconnexion
      </button>
    </form>
  );
}
