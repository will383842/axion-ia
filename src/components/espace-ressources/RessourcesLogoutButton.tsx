"use client";
// use-client: bouton de déconnexion espace ressources (useTransition + router).

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { logoutRessourcesAction } from "@/server/actions/ressources/auth.actions";
import { RESSOURCES_CONNEXION_PATH } from "@/server/ressources/routes";

/** `v2027` : habillage de la maquette (même action, même redirection) ; sans lui, le bouton actuel. */
export function RessourcesLogoutButton({ v2027 = false }: { v2027?: boolean }): React.ReactElement {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await logoutRessourcesAction();
          router.replace(RESSOURCES_CONNEXION_PATH);
          router.refresh();
        })
      }
      {...(v2027 ? { "aria-label": "Quitter l’espace" } : {})}
      className={v2027 ? "quit" : "text-terracotta hover:underline disabled:opacity-50"}
    >
      {v2027 ? (
        <>
          <svg
            className="i"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />
          </svg>
          <span>Quitter</span>
        </>
      ) : (
        "Déconnexion"
      )}
    </button>
  );
}
