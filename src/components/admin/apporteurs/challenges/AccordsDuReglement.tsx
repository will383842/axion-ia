// « Règlement accepté par » (F-M4).

import { AdminCard } from "@/components/admin/ui";
import type { AccordDonne } from "@/features/apporteurs-reseau/accords-console";

const jour = (d: Date) => d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });

export function AccordsDuReglement({ lignes }: { lignes: ReadonlyArray<AccordDonne> }) {
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-3)] font-semibold">
        Règlement accepté par ({lignes.length})
      </h2>
      {lignes.length === 0 ? (
        <p>Personne pour l&apos;instant.</p>
      ) : (
        <ul className="flex flex-col gap-1 break-words">
          {lignes.map((l) => (
            <li key={l.id}>
              {l.nom}, le {jour(l.accepteLe)},{" "}
              {l.canal === "courriel_archive" ? "par e-mail" : "dans son espace"}
            </li>
          ))}
        </ul>
      )}
    </AdminCard>
  );
}
