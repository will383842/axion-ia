// Bloc « Campagnes du mois », sous la grille du calendrier. Server Component, aucun JavaScript client.
// L'état est écrit dans chaque ligne ; le trait (plein, tirets, gris, pointillés) ne fait que le doubler.

import { lienCampagneAxion, lienConsole } from "../liens";
import type { DonneesCampagnesMois, LigneCampagneMois } from "./lire-campagnes-mois";
import "./campagnes-mois.css";

function libelle(jour: string, aujourdhui: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: jour.slice(0, 4) === aujourdhui.slice(0, 4) ? undefined : "numeric",
    timeZone: "UTC",
  }).format(new Date(`${jour}T00:00:00.000Z`));
}

type Cle = "enCours" | "programmees" | "enPause" | "brouillons";

const LISTES: ReadonlyArray<{
  cle: Cle;
  titre: string;
  classe: string;
  texte: (l: LigneCampagneMois, aujourdhui: string) => string;
}> = [
  {
    cle: "enCours",
    titre: "En cours",
    classe: "cc-cm-cours",
    texte: (l, a) =>
      l.finDepassee && l.fin !== null
        ? `date de fin dépassée (${libelle(l.fin, a)})`
        : `${l.fin === null ? "sans date de fin" : `jusqu'au ${libelle(l.fin, a)} environ`}, ${l.parJour} par jour`,
  },
  {
    cle: "programmees",
    titre: "Programmées",
    classe: "cc-cm-prog",
    texte: (l, a) =>
      l.imminente || l.debut === null
        ? "démarre dans quelques minutes"
        : `démarre le ${libelle(l.debut, a)}`,
  },
  {
    cle: "enPause",
    titre: "En pause",
    classe: "cc-cm-pause",
    texte: () => "en pause, rien ne s'écrit",
  },
  {
    cle: "brouillons",
    titre: "Brouillons, non lancés",
    classe: "cc-cm-brouillon",
    texte: (l, a) =>
      l.debut === null
        ? "sans date, non lancée"
        : `début prévu le ${libelle(l.debut, a)}, non lancée`,
  },
];

export function CampagnesDuMois({
  adminPrefix,
  donnees,
  ecriture = false,
}: {
  adminPrefix: string;
  donnees: DonneesCampagnesMois;
  ecriture?: boolean;
}) {
  const pleines = LISTES.filter((x) => donnees[x.cle].length > 0);
  return (
    <section className="cc-cm" aria-labelledby="cal-campagnes">
      <h2 id="cal-campagnes">Campagnes du mois</h2>
      {pleines.length === 0 ? <p className="cc-date">Aucune campagne ce mois-ci.</p> : null}
      {pleines.map((x) => (
        <div key={x.cle}>
          <h3>{x.titre}</h3>
          <ul className={x.classe}>
            {donnees[x.cle].map((l) => (
              <li key={l.id}>
                <a href={lienCampagneAxion(adminPrefix, l.id)}>{l.nom}</a>
                {` — ${x.texte(l, donnees.aujourdhui)}`}
                {ecriture && x.cle === "brouillons" ? (
                  <>
                    {" "}
                    <a
                      href={lienConsole(adminPrefix, "campagnes", { lancer: l.id }, "lancer")}
                      aria-label={`Lancer ${l.nom} : voir le coût avant de confirmer`}
                    >
                      Lancer
                    </a>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
