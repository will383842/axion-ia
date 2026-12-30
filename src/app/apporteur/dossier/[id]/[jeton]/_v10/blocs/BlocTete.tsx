import type { ReactNode } from "react";

import { Bloc, type Fond } from "./Bloc";

export type FondTete = Extract<Fond, "encre" | "safran" | "terracotta" | "vert">;

/**
 * Le grand bloc de tête d'une page : titre (dernier mot en Fraunces italique) puis le contenu clé
 * (montant, date, chemin). Un seul par page. Serveur.
 */
export function BlocTete({
  fond = "encre",
  titre,
  accent,
  niveau = 1,
  decor,
  href,
  children,
}: {
  fond?: FondTete;
  titre: string;
  /** Le mot en italique, écrit après `titre`. */
  accent?: string;
  niveau?: 1 | 2;
  decor?: ReactNode;
  href?: string;
  children?: ReactNode;
}) {
  const Titre = niveau === 1 ? "h1" : "h2";
  return (
    <Bloc fond={fond} href={href} decor={decor} className="sb-tete min-w-0">
      <Titre className="sb-titre-page">
        {titre}
        {accent ? (
          <>
            {" "}
            <em data-accent="">{accent}</em>
          </>
        ) : null}
      </Titre>
      {children ? <div className="sb-tete-bas">{children}</div> : null}
    </Bloc>
  );
}
