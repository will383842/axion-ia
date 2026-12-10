/**
 * Console V10 — Argent : « Marquer cette commission versée ? ». Confirmation dans un <details>
 * (fermé par défaut) AVANT l'action existante, qui est passée en enfant et reste inchangée.
 * Aucun JavaScript : le <details> est natif.
 */
export function TiroirVerse({
  montant,
  children,
}: {
  /** Montant déjà formaté (« 500,00 € »). */
  montant: string;
  /** L'action existante (formulaire « Virement fait »). */
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <details className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]">
      <summary className="flex min-h-[44px] cursor-pointer items-center px-4 text-[length:var(--text-admin-md)] font-medium">
        Marquer versée…
      </summary>
      <div className="flex flex-col gap-[var(--space-admin-3)] border-t border-[color:var(--color-admin-border)] p-4">
        <p className="text-[length:var(--text-admin-md)] font-semibold">
          Marquer cette commission versée ?
        </p>
        <p className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
          Montant : {montant}. Le virement doit être parti. Cette action est enregistrée.
        </p>
        {children}
      </div>
    </details>
  );
}
