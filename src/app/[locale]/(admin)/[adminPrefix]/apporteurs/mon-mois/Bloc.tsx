/** Un des trois blocs numérotés de « Mon mois », et ce qu'il dit quand sa lecture échoue. */
import { AdminCard } from "@/components/admin/ui";

export function Bloc({
  id,
  titre,
  children,
}: {
  id: string;
  titre: string;
  children: React.ReactNode;
}) {
  return (
    <AdminCard as="section" aria-label={titre}>
      <div className="flex flex-col gap-[var(--space-admin-4)]">
        <h2 id={id} className="text-[22px] font-semibold">
          {titre}
        </h2>
        {children}
      </div>
    </AdminCard>
  );
}

export function EnPanne() {
  return (
    <p role="alert" className="admin-alert admin-alert-error">
      Mise à jour en cours
    </p>
  );
}

export const LIEN = "inline-flex min-h-[48px] items-center underline";
