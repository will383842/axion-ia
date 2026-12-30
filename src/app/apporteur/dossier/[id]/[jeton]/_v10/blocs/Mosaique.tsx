import type { ReactNode } from "react";

/** La mosaïque du style B : 12 colonnes ; sur tablette et téléphone, les cases s'élargissent. Serveur. */
export function Mosaique({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`sb-mosaique ${className}`.trim()}>{children}</div>;
}

export type Largeur = 3 | 4 | 5 | 6 | 7 | 8 | 12;

/** Une case de la mosaïque ; `moitie` : deux cases côte à côte au téléphone. */
export function Case({
  largeur = 12,
  moitie = false,
  children,
}: {
  largeur?: Largeur;
  moitie?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="sb-case" data-largeur={largeur} data-moitie={moitie || undefined}>
      {children}
    </div>
  );
}
