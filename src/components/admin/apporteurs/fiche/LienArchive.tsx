"use client";
// use-client: copie dans le presse-papiers (état local, Server Action)

// Fiche d'un apporteur résilié : copier le lien d'accès à ses pièces (PR K, 2464).
// Aucun e-mail n'est envoyé.

import { useState, useTransition } from "react";

import { lienArchiveAction } from "@/features/apporteurs-reseau/actions-apporteurs";
import { appelSur } from "@/features/apporteurs-reseau/appel-sur";

export function LienArchive({ apporteurId }: { apporteurId: string }) {
  const [enCours, demarrer] = useTransition();
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  // Le lien, affiché en lecture seule dès qu'il a été demandé : copiable à la main si le
  // presse-papiers est refusé.
  const [lien, setLien] = useState<string | null>(null);
  async function copier(texte: string) {
    try {
      await navigator.clipboard.writeText(texte);
      setRetour({ ok: true, message: "Lien copié. Aucun e-mail n'a été envoyé." });
    } catch {
      setRetour({
        ok: false,
        message: "Copie impossible : sélectionnez le lien affiché ci-dessous et copiez-le.",
      });
    }
  }
  return (
    <div className="flex flex-col gap-[var(--space-admin-2)]">
      <div>
        <button
          type="button"
          className="admin-button-secondary"
          disabled={enCours}
          onClick={() =>
            demarrer(async () => {
              const r = await appelSur(() => lienArchiveAction({ apporteurId }));
              if (!r.ok) return setRetour(r);
              setLien(r.message);
              await copier(r.message);
            })
          }
        >
          Copier le lien d&apos;accès aux pièces
        </button>
      </div>
      {lien ? (
        <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
          <input
            readOnly
            className="admin-input min-w-0 flex-1"
            aria-label="Lien d'accès aux pièces"
            value={lien}
            onFocus={(e) => e.currentTarget.select()}
          />
          <button
            type="button"
            className="admin-button-secondary"
            onClick={() => void copier(lien)}
          >
            Copier
          </button>
        </div>
      ) : null}
      {retour ? (
        <p role={retour.ok ? "status" : "alert"} className="text-[length:var(--text-admin-sm)]">
          {retour.message}
        </p>
      ) : null}
    </div>
  );
}
