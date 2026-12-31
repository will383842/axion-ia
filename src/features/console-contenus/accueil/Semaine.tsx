// « Ce qui sort cette semaine » : sept jours à hauteur fixe, pastilles courtes (au plus 3 par jour
// puis « +N »), légende des familles dessous. Chaque pastille mène à sa fiche ; le texte masqué
// `cc-sr` redit l'état : l'information ne passe jamais par la couleur seule.

import type { CSSProperties } from "react";
import type { JourCalendrier } from "../calendrier-donnees";
import { Pastilles } from "../Pastilles";

const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  timeZone: "UTC",
});

const FAMILLES_LEGENDE: ReadonlyArray<readonly [string, string]> = [
  ["Guides", "var(--cc-prune-pale)"],
  ["Villes", "var(--cc-lime)"],
  ["Actualités", "var(--cc-mand-doux)"],
];

export function Semaine({
  adminPrefix,
  jours,
  aujourdhui,
}: {
  adminPrefix: string;
  jours: ReadonlyArray<JourCalendrier>;
  aujourdhui: string;
}) {
  return (
    <>
      <ul className="cc-semaine" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {jours.map((j) => {
          const classe = j.jour === aujourdhui ? " cc-auj" : j.jour < aujourdhui ? " cc-passe" : "";
          return (
            <li key={j.jour} className={`cc-jour${classe}`}>
              <b>
                {FORMAT_JOUR.format(new Date(`${j.jour}T12:00:00.000Z`))}
                {j.jour === aujourdhui ? <span className="cc-sr"> (aujourd&apos;hui)</span> : null}
              </b>
              <Pastilles
                adminPrefix={adminPrefix}
                elements={j.elements}
                passe={j.jour < aujourdhui}
              />
            </li>
          );
        })}
      </ul>
      <div className="cc-legende" aria-label="Couleurs des familles">
        {FAMILLES_LEGENDE.map(([libelle, couleur]) => (
          <span key={libelle} style={{ "--cc-c": couleur } as CSSProperties}>
            {libelle}
          </span>
        ))}
      </div>
    </>
  );
}
