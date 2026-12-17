import type { ReactNode } from "react";
import type { PageRefonte } from "@/lib/refonte/pages";
import { FeuillePages2027 } from "./FeuillePages2027";

/**
 * Racine de toute page v2027 : classe `.p27` (toutes les règles du socle y sont sous), marqueur `data-refonte="2027"`
 * (preuve de bascule), feuille du socle. Composant serveur, sans JavaScript client.
 */
export function CadrePage2027({ cle, children }: { cle: PageRefonte; children: ReactNode }) {
  return (
    <div className="p27" data-refonte="2027" data-page={cle}>
      <FeuillePages2027 />
      {children}
    </div>
  );
}
