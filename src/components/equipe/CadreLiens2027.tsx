/**
 * Cadre 2027 des pages équipe « lien personnel » et « Écrire à » : socle, feuille propre
 * (`public/refonte/pages/equipe-liens.css`). Composant SERVEUR, aucun JavaScript. Pas d'en-tête, de pied ni de
 * `<main>` : la mise en page `[locale]` les pose déjà.
 */
import type { ReactNode } from "react";

import { FeuillePage2027, FeuillePages2027 } from "@/components/pages-2027/socle/FeuillePages2027";

export function CadreLiens2027({ page, children }: { page: string; children: ReactNode }) {
  return (
    <div className="p27" data-refonte="2027" data-page={page}>
      <FeuillePages2027 />
      <FeuillePage2027 cle="equipe-liens" />
      {children}
    </div>
  );
}
