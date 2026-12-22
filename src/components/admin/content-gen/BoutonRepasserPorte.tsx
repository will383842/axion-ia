"use client";
// use-client: état en cours, message de retour et router.refresh() après l'action.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { repasserPorte } from "@/server/actions/content-gen/repasser-porte";

/** Rejoue la porte qualité sur le texte actuel de la fiche, sans le régénérer ni le modifier. */
export function BoutonRepasserPorte({ reviewId }: { reviewId: string }): React.ReactElement {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);

  const cliquer = (): void => {
    demarrer(async () => {
      try {
        const r = await repasserPorte(reviewId);
        setRetour({ ok: r.ok, message: r.message ?? (r.ok ? "Porte repassée." : "Refusé.") });
      } catch {
        setRetour({ ok: false, message: "Échec inattendu. Rien n'a été modifié." });
      }
      router.refresh();
    });
  };

  return (
    <div className="mb-[var(--space-admin-4)]">
      <button
        type="button"
        className="admin-button-ghost"
        onClick={cliquer}
        disabled={enCours}
        aria-busy={enCours}
      >
        {enCours ? "Porte en cours…" : "Repasser la porte (sans régénérer)"}
      </button>
      {retour ? (
        <p role="status" className="admin-meta-block">
          {retour.message}
        </p>
      ) : null}
    </div>
  );
}
