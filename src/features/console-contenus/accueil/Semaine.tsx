// « Ce qui sort cette semaine » : sept jours, chaque titre mène à sa fiche.
// Publié = couleur pleine + ✓ ; prévu (ou à relire) = pointillés + ◷. Le texte masqué `cc-sr`
// redit l'état : l'information ne passe jamais par la couleur seule.

import Link from "next/link";
import type { JourCalendrier } from "../calendrier-donnees";
import { CLASSE_FAMILLE, LIBELLE_FAMILLE } from "../famille";
import { lienFiche } from "../liens";

const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  timeZone: "UTC",
});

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
                {j.jour === aujourdhui ? " · aujourd'hui" : ""}
              </b>
              {j.elements.map((e) => (
                <div
                  key={e.cle}
                  className={`cc-art ${CLASSE_FAMILLE[e.famille]} ${e.etat === "publie" ? "cc-pub" : "cc-prevu"}`}
                >
                  <span className="cc-sr">
                    {e.etat === "publie" ? "Publié" : e.etat === "a_relire" ? "À relire" : "Prévu"}
                    {" · "}
                    {LIBELLE_FAMILLE[e.famille]} :{" "}
                  </span>
                  <Link
                    href={lienFiche(adminPrefix, e.cle)}
                    style={{ color: "inherit", display: "inline-block", minHeight: 24 }}
                  >
                    {e.titre}
                  </Link>
                  {e.etat === "a_relire" ? " (à relire)" : ""}
                </div>
              ))}
            </li>
          );
        })}
      </ul>
      <div className="cc-etat-leg">
        <span>✓ publié : couleur pleine</span>
        <span>◷ prévu : pointillés</span>
      </div>
    </>
  );
}
