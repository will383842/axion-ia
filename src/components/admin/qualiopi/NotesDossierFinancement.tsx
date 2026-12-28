/**
 * Notes d'un dossier de financement : refus déclaré par l'entreprise, parts non recalculées…
 * Texte brut, sauts de ligne gardés. Console seulement : jamais dans une page publique.
 */
export function NotesDossierFinancement({
  notes,
}: {
  notes?: string | null | undefined;
}): React.ReactElement | null {
  const texte = notes?.trim();
  if (!texte) return null;
  return (
    <div className="my-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
      <p className="font-semibold text-[color:var(--color-admin-fg)]">Notes du dossier</p>
      <p className="break-words whitespace-pre-line text-[color:var(--color-admin-warning-fg)]">
        {texte}
      </p>
    </div>
  );
}
