import type { ReactNode } from "react";

import { TEXTES_COMMUNS } from "../textes-v10/communs";

/**
 * Feuille ouvrante en `<details>` (aucun JavaScript) : feuille basse sous 768 px, panneau de 480 px
 * à droite au-dessus. `ouverture` = le libellé du résumé, qui devient « Fermer » une fois ouvert. Serveur.
 */
export function Feuille({
  titre,
  ouverture,
  children,
}: {
  titre: string;
  ouverture: string;
  children: ReactNode;
}) {
  return (
    <details className="group">
      <summary className="bg-terracotta focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer list-none items-center rounded-xl px-5 text-[17px] font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">{ouverture}</span>
        <span className="hidden group-open:inline">{TEXTES_COMMUNS.fermer}</span>
      </summary>
      <div className="bg-paper border-border fixed inset-x-0 bottom-0 z-40 max-h-[85dvh] overflow-y-auto rounded-t-2xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-12px_32px_-12px_rgb(42_37_32/0.3)] md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-[480px] md:rounded-none md:rounded-l-2xl md:pb-5">
        <h3 className="text-fg mb-4 text-[22px] font-extrabold">{titre}</h3>
        {children}
      </div>
    </details>
  );
}
