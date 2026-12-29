// Signature, accès, erreurs (nouvel espace) : la marque au centre, sans menu. Sans dépendance serveur :
// la page d'erreur (composant client) l'emploie aussi.
import type { ReactNode } from "react";

export function CadreSeul({ children }: { children: ReactNode }) {
  return (
    <div data-cadre-v10="">
      <main data-page-b="" className="sb-pile sb-seul">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG officiel, taille fixe. */}
        <img
          src="/images/axion-ia-logo-vectoriel-couleur.svg"
          alt="Axion-IA.com"
          width={1229}
          height={521}
          className="sb-seul-logo"
        />
        {children}
      </main>
    </div>
  );
}
