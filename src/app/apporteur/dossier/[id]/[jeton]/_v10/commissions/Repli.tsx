import type { ReactNode } from "react";

import { Chevron } from "../blocs/Chevron";

/** Un bloc replié (`<details>` natif, sans JavaScript) avec son signe d'ouverture. Serveur. */
export function Repli({
  titre,
  children,
  className = "",
  ouvert = false,
  bloc,
}: {
  titre: ReactNode;
  children: ReactNode;
  className?: string;
  /** Contrat terminé (page simple, sans résumé) : le contenu reste visible. */
  ouvert?: boolean;
  /** Le nom du bloc, posé sur `<details>` (`data-bloc`). */
  bloc?: string;
}) {
  return (
    <details className={className} open={ouvert || undefined} data-bloc={bloc}>
      <summary className="bg-paper text-fg focus-visible:outline-mocha flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-3 text-[18px] font-extrabold shadow-[var(--sb-ombre)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">{titre}</span>
        <Signe />
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

/** Le signe d'ouverture, le même que sur les autres écrans. Décoratif : l'état est porté par `<details>`. */
export function Signe() {
  return (
    <span
      aria-hidden="true"
      data-signe=""
      className="text-terracotta-deep inline-flex shrink-0 [[open]>summary>&]:rotate-180"
    >
      <Chevron />
    </span>
  );
}
