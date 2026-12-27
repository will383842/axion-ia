/**
 * Feuille qui monte du bas (téléphone) ou boîte centrée (ordinateur). Sans JavaScript : son ouverture est un état de
 * l'adresse, « Fermer » est un lien, et le reste de la page est `inert` (cf. `ChassisClient`), donc le clavier reste
 * dans la feuille.
 */
import type { ReactNode } from "react";

import { Picto } from "./Pictos";

export function Feuille({
  titre,
  fermerHref,
  children,
}: {
  titre: string;
  fermerHref: string;
  children: ReactNode;
}) {
  return (
    <div className="voile">
      <div
        className="ec-feuille"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ec-feuille-titre"
      >
        <a className="fermer" href={fermerHref} aria-label="Fermer">
          <Picto nom="err" />
        </a>
        <h2 id="ec-feuille-titre">{titre}</h2>
        {children}
      </div>
    </div>
  );
}
