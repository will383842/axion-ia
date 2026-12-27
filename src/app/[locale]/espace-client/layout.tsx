/**
 * Espace client entreprise (ADR 0086) : `noindex`, sans référent, sans élément tiers de la coquille.
 *
 * Ce fichier ne protège pas l'accès. La mesure d'audience est coupée par `routes-privees.ts`, les
 * en-têtes sont posés par `src/proxy.ts`, et chaque page relit la session et l'interrupteur.
 */
import type { Metadata } from "next";
import type { ReactElement, ReactNode } from "react";

export const metadata: Metadata = {
  title: "Espace client",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const MASQUER_TIERS = "body:has(.espace-client-layout) [data-tiers]{display:none!important}";

export default function EspaceClientLayout({ children }: { children: ReactNode }): ReactElement {
  return (
    <div className="espace-client-layout min-h-screen">
      <style dangerouslySetInnerHTML={{ __html: MASQUER_TIERS }} />
      {children}
    </div>
  );
}
