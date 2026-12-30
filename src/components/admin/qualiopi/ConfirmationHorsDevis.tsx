/**
 * Cases « cette facture ne concerne pas le devis X », sous un refus du serveur (délai d'un devis).
 * Importé par des formulaires clients : pas de directive propre.
 */
export interface DevisAConfirmer {
  id: string;
  numero: string;
}

export function ConfirmationHorsDevis({
  devis,
  coches,
  onChange,
}: {
  devis: ReadonlyArray<DevisAConfirmer>;
  coches: ReadonlyArray<string>;
  onChange: (coches: string[]) => void;
}): React.ReactElement | null {
  if (devis.length === 0) return null;
  return (
    <div className="flex flex-col gap-[var(--space-admin-1)]">
      {devis.map((d) => (
        <label key={d.id} className="flex items-center gap-[var(--space-admin-2)]">
          <input
            type="checkbox"
            checked={coches.includes(d.id)}
            onChange={(e) =>
              onChange(e.target.checked ? [...coches, d.id] : coches.filter((id) => id !== d.id))
            }
          />
          <span>Cette facture ne concerne pas le devis {d.numero}.</span>
        </label>
      ))}
    </div>
  );
}
