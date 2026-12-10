import type { ReactNode } from "react";

/** Carte de papier : ombre douce en couches, grands rayons. Serveur. */
export function Carte({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`bg-paper border-border rounded-2xl border p-5 shadow-[0_1px_2px_rgb(42_37_32/0.06),0_8px_24px_-12px_rgb(42_37_32/0.16)] md:p-6 ${className}`}
    >
      {children}
    </div>
  );
}
