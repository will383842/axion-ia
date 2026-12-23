// Attente de « Voir son espace » : la forme d'un en-tête de fiche (CLS 0). Serveur.

import { AdminLoadingState } from "@/components/admin/ui";

export default function Loading(): React.ReactElement {
  return (
    <div className="mx-auto w-full max-w-[1280px] px-[var(--space-admin-6)] py-[var(--space-admin-6)]">
      <AdminLoadingState
        variant="detail-header"
        ariaLabel="Chargement de l'espace de l'apporteur"
      />
    </div>
  );
}
