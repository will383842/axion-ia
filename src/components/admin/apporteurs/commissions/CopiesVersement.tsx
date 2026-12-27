"use client";
// use-client: navigator.clipboard — « Copier le montant », « Copier la référence ».

import { useState } from "react";

export function CopiesVersement({ montant, reference }: { montant: string; reference: string }) {
  const [message, setMessage] = useState<string | null>(null);

  async function copier(texte: string, libelle: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(texte);
      setMessage(`${libelle} copié`);
    } catch {
      setMessage(`Copie impossible : ${texte}`);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
      <button
        type="button"
        className="admin-button-ghost"
        onClick={() => copier(montant, "Montant")}
      >
        Copier le montant
      </button>
      <button
        type="button"
        className="admin-button-ghost"
        onClick={() => copier(reference, "Référence")}
      >
        Copier la référence
      </button>
      <span aria-live="polite" className="admin-muted">
        {message ?? ""}
      </span>
    </div>
  );
}
