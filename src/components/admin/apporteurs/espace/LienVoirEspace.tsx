// Le bouton « Voir son espace » de la fiche d'un apporteur (plan ACCES-ESPACE-APPORTEUR, lot 6 ;
// « voir en tant que » depuis le 2026-12-11). Composant SERVEUR. Ne rend RIEN pour un rôle qui
// n'est pas administrateur (`peutEmprunterEspace` : `super_admin`, `admin`). L'adresse est gardée :
// elle mène à l'écran qui ouvre la session d'emprunt.

import { AdminButton } from "@/components/admin/ui";
import { peutEmprunterEspace } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";

export function LienVoirEspace({
  role,
  adminPrefix,
  apporteurId,
}: {
  role: string | null | undefined;
  adminPrefix: string;
  apporteurId: string;
}): React.JSX.Element | null {
  if (!peutEmprunterEspace(role)) return null;
  return (
    <AdminButton variant="secondary" href={`/fr/${adminPrefix}/apporteurs/${apporteurId}/espace`}>
      Voir son espace
    </AdminButton>
  );
}
