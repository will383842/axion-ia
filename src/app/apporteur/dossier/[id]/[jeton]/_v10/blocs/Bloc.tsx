import type { ReactNode } from "react";

/** Les fonds du style B : uniquement des couleurs de la charte (voir `espace-apporteur.css`). */
export type Fond =
  | "blanc"
  | "sable"
  | "peche"
  | "pechevif"
  | "jaune"
  | "safran"
  | "encre"
  | "terracotta"
  | "vert"
  | "vertdoux";

/** La carte du style B : grands rayons, fond franc. Avec `href`, toute la carte est un lien. Serveur. */
export function Bloc({
  fond = "blanc",
  href,
  decor,
  className = "",
  children,
  id,
}: {
  fond?: Fond;
  href?: string | undefined;
  /** Un dessin décoratif (voir `dessins.tsx`), posé derrière le contenu. */
  decor?: ReactNode;
  className?: string;
  children: ReactNode;
  id?: string;
}) {
  const classes = `sb-bloc ${className}`.trim();
  return href === undefined ? (
    <section id={id} className={classes} data-fond={fond}>
      {decor}
      {children}
    </section>
  ) : (
    <a id={id} href={href} className={classes} data-fond={fond}>
      {decor}
      {children}
    </a>
  );
}
