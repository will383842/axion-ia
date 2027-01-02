"use client";
// use-client: useActionState (la raison d'un refus reste à l'écran, la saisie aussi).

// Le formulaire du seul accord. Tout ce qu'il montre est rendu par le serveur (`RelectureDuLot`) : ici,
// seulement l'envoi, pour ne pas alourdir la console.

import { startTransition, useActionState, type ReactNode } from "react";

import {
  publierPlusieursAction,
  type EtatProgrammation,
} from "@/features/apporteurs-reseau/actions-calendrier-console";

export function AccordDuLot({
  ferme,
  libelle,
  children,
}: {
  /** Un contrôle refusé ou un brouillon disparu : le bouton reste fermé. Le serveur rejoue tout. */
  ferme: boolean;
  libelle: string;
  children: ReactNode;
}) {
  const [etat, publier, enCours] = useActionState<EtatProgrammation, FormData>(
    publierPlusieursAction,
    { message: null },
  );
  return (
    <form
      action={publier}
      // Sans cela, React vide le formulaire : la saisie serait perdue à chaque refus.
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => publier(fd));
      }}
      className="group/lot flex min-w-0 flex-col gap-[var(--space-admin-4)]"
    >
      {children}
      {etat.message ? (
        <p role="alert" className="break-words text-[color:var(--color-admin-danger)]">
          {etat.message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={ferme || enCours}
        className="admin-button min-h-[48px]! self-start disabled:opacity-50"
      >
        {libelle}
      </button>
    </form>
  );
}
