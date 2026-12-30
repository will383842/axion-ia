"use client";
// use-client: Next.js convention pour error boundaries (reset prop + state).
//
// Audit console content-gen 2026-12-16 (défaut 7) : une panne d'une page du
// générateur (monitoring, coûts, jobs…) reste dans la section et ramène au
// tableau de bord du générateur, au lieu de l'écran d'erreur global.

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { capturerErreurDeFrontiere } from "@/lib/observability/sentry-client-lazy";
import { AdminErrorState } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { DIGEST_ACCES_REFUSE } from "@/server/content-gen/shared/digest-acces-refuse";

export default function ContentGenErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): React.ReactElement {
  const params = useParams<{ adminPrefix?: string }>();
  // Lien ABSOLU : « ../ » menait, selon l'URL, à une page intermédiaire sans contenu.
  const retour = `/fr/${params?.adminPrefix ?? "admin"}/content-gen`;
  // Un refus de rôle n'est pas une panne : on le dit, sans le signaler comme incident.
  const refus = error.digest === DIGEST_ACCES_REFUSE;
  useEffect(() => {
    if (refus) return;
    // Audit deploy-unstuck 2026-05-18 — verbose console pour debug admin crash
    // post-deploy. À retirer quand la cause root sera identifiée.
    if (process.env.NODE_ENV !== "production") {
      console.error("[ADMIN ERROR BOUNDARY] message:", error.message);
      console.error("[ADMIN ERROR BOUNDARY] stack:", error.stack);
      console.error("[ADMIN ERROR BOUNDARY] digest:", error.digest);
      console.error("[ADMIN ERROR BOUNDARY] name:", error.name);
      console.error("[ADMIN ERROR BOUNDARY] cause:", error.cause);
    }
    // 🔴 2026-09-09 — CETTE CAPTURE EXISTAIT DEPUIS MAI ET NE RAPPORTAIT RIEN.
    // `Sentry.captureException` sans client attaché ne lève pas : elle
    // abandonne l'événement en silence. Or le SDK ne s'initialise qu'à
    // l'inactivité du fil principal (repli 3 s, `instrumentation-client.ts`),
    // et une erreur de console admin arrive avant. L'instrumentation paraissait
    // donc en place — c'est le pire état pour un instrument.
    void capturerErreurDeFrontiere(error, "admin-error");
  }, [error, refus]);

  if (refus) {
    return (
      <AccesRefuse
        motif="Cette page du générateur est réservée aux éditeurs et aux administrateurs."
        retourHref={`/fr/${params?.adminPrefix ?? "admin"}`}
      />
    );
  }

  // Ni message, ni stack, ni digest en production : l'incident est déjà signalé.
  const detailString =
    process.env.NODE_ENV === "production"
      ? ""
      : `${error.message}\n${error.stack ?? ""}\n${error.digest ? `digest: ${error.digest}` : ""}`;

  return (
    <AdminErrorState
      title="Une erreur est survenue dans la console"
      description="La page admin n'a pas pu se charger. Vous pouvez réessayer ou revenir au tableau de bord. L'incident a été automatiquement signalé."
      {...(detailString ? { detail: detailString } : {})}
      retryAction={
        <button type="button" onClick={reset} className="admin-button">
          Réessayer
        </button>
      }
      backAction={
        <a href={retour} className="admin-button-ghost">
          Retour au générateur de contenu
        </a>
      }
    />
  );
}
