// Squelette d'attente de la fiche d'un apporteur (refonte console, lot 2) : un en-tête, puis des
// cartes, pour que la mise en page ne saute pas à l'arrivée du contenu (CLS 0).
// Server Component.

import { AdminLoadingState } from "@/components/admin/ui";

export default function Loading(): React.ReactElement {
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <AdminLoadingState variant="detail-header" ariaLabel="Chargement de la fiche" />
      <AdminLoadingState variant="card" count={2} announce={false} />
    </div>
  );
}
