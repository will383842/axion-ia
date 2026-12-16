"use client";
// use-client: état de transition (clic en cours) et message de retour sous le bouton.
//
// « Créer la fiche prospect » (lot L1b). Un seul clic, aucune confirmation : le geste ne détruit
// rien et deux clics donnent une seule fiche (la porte unique retrouve celle du premier).
// Le refus se DIT, en mots simples : un bouton qui ne fait rien et ne dit rien se reclique.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { creerFicheProspectAction } from "@/features/admin-submissions/fiche-prospect-action";

export function BoutonCreerFicheProspect({
  submissionId,
}: {
  submissionId: string;
}): React.ReactElement {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);

  function creer(): void {
    setRetour(null);
    startTransition(async () => {
      const r = await creerFicheProspectAction(submissionId);
      setRetour({ ok: r.ok, message: r.message });
      if (r.ok) router.refresh();
    });
  }

  return (
    <div className="mt-[var(--space-admin-3)] flex flex-wrap items-center gap-[var(--space-admin-3)]">
      <button
        type="button"
        disabled={enCours}
        onClick={creer}
        className="admin-button-secondary"
        data-testid="creer-fiche-prospect"
      >
        {enCours ? "Création en cours…" : "Créer la fiche prospect"}
      </button>
      <p
        role="status"
        data-testid="creer-fiche-prospect-retour"
        className={
          retour?.ok === false
            ? "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-destructive)]"
            : "text-[length:var(--text-admin-sm)]"
        }
      >
        {retour?.message ?? ""}
      </p>
    </div>
  );
}
