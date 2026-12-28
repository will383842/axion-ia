import type { ReactNode } from "react";

/** Carte de papier : ombre douce en couches, grands rayons. Serveur. */
export function Carte({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`bg-paper border-border rounded-2xl border p-5 shadow-[0_1px_2px_color-mix(in_srgb,var(--color-mocha)_6%,transparent),0_12px_24px_-10px_color-mix(in_srgb,var(--color-mocha)_16%,transparent),0_28px_48px_-26px_color-mix(in_srgb,var(--color-mocha)_22%,transparent)] md:p-6 ${className}`}
    >
      {children}
    </div>
  );
}
