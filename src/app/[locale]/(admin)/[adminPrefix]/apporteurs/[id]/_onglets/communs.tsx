// Fiche apporteur : petites pièces communes aux fichiers d'onglet (sorties telles quelles de `page.tsx`).
import { AdminCard } from "@/components/admin/ui";
import { lireFicheApporteur } from "@/features/apporteurs-reseau/requetes-console";

export const jour = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

export const jourHeure = (d: Date) =>
  `${jour(d)} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}`;

export function Ligne({ libelle, valeur }: { libelle: string; valeur: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap justify-between gap-[var(--space-admin-2)] border-b border-[color:var(--color-admin-border)] py-[var(--space-admin-2)] last:border-b-0">
      <span className="text-[color:var(--color-admin-fg-muted)]">{libelle}</span>
      <span className="max-w-full min-w-0 text-right font-medium [overflow-wrap:anywhere]">
        {valeur ?? "—"}
      </span>
    </div>
  );
}

export function ReserveAdmin({ quoi }: { quoi: string }) {
  return (
    <AdminCard as="section">
      <p className="text-[color:var(--color-admin-fg-muted)]">
        {quoi} : réservé à l&apos;administration.
      </p>
    </AdminCard>
  );
}

export const MASQUE = "Réservé aux rôles autorisés";

export type Fiche = NonNullable<Awaited<ReturnType<typeof lireFicheApporteur>>>;
