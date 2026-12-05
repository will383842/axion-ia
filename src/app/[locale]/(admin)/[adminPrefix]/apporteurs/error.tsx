"use client";
// use-client: convention Next.js des frontières d'erreur (prop reset, effet de signalement).

// Frontière propre à la console des apporteurs : une panne de lecture d'une page de cette section
// ne montre pas l'écran générique de toute la console, et ne donne AUCUN détail technique.

import { useEffect } from "react";

import { AdminErrorState } from "@/components/admin/ui";
import { capturerErreurDeFrontiere } from "@/lib/observability/sentry-client-lazy";

export default function ErreurApporteurs({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): React.ReactElement {
  useEffect(() => {
    void capturerErreurDeFrontiere(error, "admin-error");
  }, [error]);

  return (
    <AdminErrorState
      title="Cette page des apporteurs n'a pas pu s'afficher"
      description="Le serveur a rencontré une erreur en préparant cette page des apporteurs. Rien n'a été modifié. Réessayez ; si cela continue, l'incident est déjà signalé."
      retryAction={
        <button type="button" onClick={reset} className="admin-button">
          Réessayer
        </button>
      }
    />
  );
}
