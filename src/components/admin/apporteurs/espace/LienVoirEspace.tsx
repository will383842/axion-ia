// Le bouton « Voir son espace » de la fiche d'un apporteur (plan ACCES-ESPACE-APPORTEUR, lot 6).
// Composant SERVEUR. Rend RIEN pour les rôles qui ne voient pas les données personnelles
// (`peutVoirEspaceApporteur`). Pas encore branché dans la fiche : c'est le lot 11.

import { AdminButton } from "@/components/admin/ui";
import { peutVoirEspaceApporteur } from "@/server/auth/habilitations";

export function LienVoirEspace({
  role,
  adminPrefix,
  apporteurId,
}: {
  role: string | null | undefined;
  adminPrefix: string;
  apporteurId: string;
}): React.JSX.Element | null {
  if (!peutVoirEspaceApporteur(role)) return null;
  return (
    <AdminButton variant="secondary" href={`/fr/${adminPrefix}/apporteurs/${apporteurId}/espace`}>
      Voir son espace
    </AdminButton>
  );
}
