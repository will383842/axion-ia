// Le badge de statut d'un contact, le même dans la liste et sur la fiche. Le dessin porte l'état par
// la FORME (la teinte seule ne suffit pas en vision des couleurs déficiente), le mot reste à côté.

import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  CircleDot,
  CircleSlash,
  ListChecks,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { AdminBadge } from "@/components/admin/ui";
import type { CodeStatutAffiche, StatutAffiche } from "@/features/admin-submissions/statut-affiche";

const ICONES: Readonly<Record<CodeStatutAffiche, LucideIcon>> = {
  "sans-suite": CircleSlash,
  archive: Archive,
  "echec-envoi": AlertTriangle,
  "a-traiter": XCircle,
  repondu: CheckCircle2,
  traite: ListChecks,
  nouveau: CircleDot,
};

export function BadgeStatut({ statut }: { statut: StatutAffiche }): React.ReactElement {
  const Icone = ICONES[statut.code];
  return (
    <AdminBadge tone={statut.ton} className="gap-1">
      <Icone size={12} aria-hidden="true" className="shrink-0" />
      {statut.libelle}
    </AdminBadge>
  );
}
