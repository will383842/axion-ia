"use client";
// use-client: le focus se pose dans le navigateur, après la redirection vers l'ancre #fiche-<id>.

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Enveloppe l'alerte de refus d'une fiche : à l'arrivée par l'ancre `#fiche-<id>` (redirection
 * après un refus), elle prend le focus pour que le lecteur d'écran et le clavier y soient amenés.
 */
export function RefusFocalise({ reviewId, children }: { reviewId: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.location.hash === `#fiche-${reviewId}`) ref.current?.focus();
  }, [reviewId]);
  return (
    <div ref={ref} role="alert" tabIndex={-1} className="cc-relire-refus">
      {children}
    </div>
  );
}
