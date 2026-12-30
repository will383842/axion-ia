import type { ReactNode } from "react";

/** Un bloc replié (`<details>` natif, sans JavaScript) avec son signe d'ouverture. Serveur. */
export function Repli({
  titre,
  children,
  className = "",
  ouvert = false,
}: {
  titre: ReactNode;
  children: ReactNode;
  className?: string;
  /** Contrat terminé (page simple, sans résumé) : le contenu reste visible. */
  ouvert?: boolean;
}) {
  return (
    <details className={className} open={ouvert || undefined}>
      <summary className="bg-paper text-fg focus-visible:outline-mocha flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-3 text-[18px] font-extrabold shadow-[var(--sb-ombre)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">{titre}</span>
        <Signe />
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

/** Le « + » qui tourne en « × » quand le repli est ouvert. Décoratif : l'état est porté par `<details>`. */
export function Signe() {
  return (
    <span
      aria-hidden="true"
      data-signe=""
      className="text-terracotta inline-block shrink-0 text-[28px] leading-none [[open]>summary>&]:rotate-45"
    >
      +
    </span>
  );
}
