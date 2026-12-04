// Squelette d'attente des pages apporteurs (refonte console, lot 0) : la forme d'un
// tableau, pour que la mise en page ne saute pas à l'arrivée du contenu (CLS 0).
// Ce bloc ANNONCE (pas de `announce={false}`) : en App Router, une navigation ne
// montre qu'UNE frontière d'attente, la plus proche du segment qui change.
// Server Component.

import { AdminLoadingState } from "@/components/admin/ui";

export default function Loading(): React.ReactElement {
  return (
    <div className="mx-auto w-full max-w-[1280px] px-[var(--space-admin-6)] py-[var(--space-admin-7)]">
      <AdminLoadingState variant="table" count={8} cols={6} ariaLabel="Chargement des apporteurs" />
    </div>
  );
}
