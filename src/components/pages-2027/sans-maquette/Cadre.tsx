import type { ReactNode } from "react";

import { FeuillePage2027, FeuillePages2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import type { CleACreer } from "@/lib/refonte/cles-a-creer";

/**
 * Racine d'une page 2027 dont la clé reste à créer dans `pages.ts` : même contrat que `CadrePage2027`
 * (classe `.p27`, marqueur `data-refonte="2027"`, feuille du socle), plus la feuille propre à la page
 * (`public/refonte/pages/<cle>.css`). Composant serveur, sans JavaScript client.
 */
export function CadreSansMaquette({ cle, children }: { cle: CleACreer; children: ReactNode }) {
  return (
    <div className="p27" data-refonte="2027" data-page={cle}>
      <FeuillePages2027 />
      <FeuillePage2027 cle={cle} />
      {children}
    </div>
  );
}
