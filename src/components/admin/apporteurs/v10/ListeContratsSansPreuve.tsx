/** La liste des apporteurs filtrée par la file « Contrats sans preuve enregistrée ». Serveur. */
import Link from "next/link";

import { AdminEmptyState, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";

export function ListeContratsSansPreuve({
  base,
  lignes,
  titre = "Contrats sans preuve",
  description = "Contrats signés ou terminés dont la preuve manque dans le dossier. Les dossiers d'essai ne sont pas comptés.",
}: {
  titre?: string;
  description?: string;
  /** `/fr/<adminPrefix>/apporteurs` */
  base: string;
  lignes: ReadonlyArray<{ id: string; nom: string; etat: string }>;
}) {
  return (
    <AdminPageShell width="wide">
      <AdminPageHeader title={titre} description={description} />
      <p>
        <Link href={base} className="inline-flex min-h-[44px] items-center underline">
          Voir tous les apporteurs
        </Link>
      </p>
      {lignes.length === 0 ? (
        <AdminEmptyState title="Rien à traiter" description="Aucun dossier concerné." />
      ) : (
        <ul className="flex flex-col gap-[var(--space-admin-3)]">
          {lignes.map((l) => (
            <li
              key={l.id}
              className="flex min-h-[44px] flex-wrap items-center justify-between gap-3 rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-4)] py-1"
            >
              <Link
                href={`${base}/${l.id}?onglet=contrat`}
                className="flex min-h-[44px] min-w-0 items-center font-medium [overflow-wrap:anywhere] underline"
              >
                {l.nom}
              </Link>
              <span>{l.etat}</span>
            </li>
          ))}
        </ul>
      )}
    </AdminPageShell>
  );
}
