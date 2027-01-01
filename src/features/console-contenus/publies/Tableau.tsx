// Tableau des articles publiés (Server Component, aucun JavaScript client).
import { LIBELLE_FAMILLE, TAG_FAMILLE } from "../famille";
import { cleFiche, lienFiche } from "../liens";
import type { LignePubliee } from "./lire-publies";

const FORMAT_DATE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "short",
});
const FORMAT_NOMBRE = new Intl.NumberFormat("fr-FR");

export function Tableau({
  adminPrefix,
  lignes,
  vide = "Aucun article publié pour ce filtre",
  legende = "Articles publiés, du plus récent au plus ancien",
}: {
  adminPrefix: string;
  lignes: ReadonlyArray<LignePubliee>;
  vide?: string | undefined;
  legende?: string | undefined;
}) {
  if (lignes.length === 0) {
    return (
      <div className="cc-vide-carte">
        <span className="cc-vide-ico" aria-hidden="true">
          ↗
        </span>
        <span className="cc-vide-txt">{vide}</span>
      </div>
    );
  }
  return (
    <div className="cc-pub-tableau-cadre">
      <table className="cc-pub-tableau">
        <caption className="cc-pub-sr">{legende}</caption>
        <thead>
          <tr>
            <th scope="col">Article</th>
            <th scope="col">Type</th>
            <th scope="col">Publié le</th>
            <th scope="col">
              Visites<span className="cc-pub-sr"> ce mois-ci</span>
            </th>
            <th scope="col">
              <span className="cc-pub-sr">Fiche</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => {
            const lien = lienFiche(adminPrefix, cleFiche("a", l.id));
            return (
              <tr key={l.id}>
                <th scope="row" title={l.titre}>
                  <span className="cc-une-ligne">{l.titre}</span>
                </th>
                <td>
                  <span className={`cc-tag ${TAG_FAMILLE[l.famille]}`}>
                    {LIBELLE_FAMILLE[l.famille]}
                  </span>
                </td>
                <td>
                  <time dateTime={l.publishedAt.toISOString()}>
                    {FORMAT_DATE.format(l.publishedAt)}
                  </time>
                </td>
                <td>
                  {l.visites !== null ? (
                    <>
                      <b>{FORMAT_NOMBRE.format(l.visites)}</b>
                      <span className="cc-pub-unite" aria-hidden="true">
                        {" "}
                        visite{l.visites > 1 ? "s" : ""}
                      </span>
                    </>
                  ) : (
                    <span title="Visites indisponibles">
                      <span aria-hidden="true">—</span>
                      <span className="cc-pub-sr">indisponibles</span>
                    </span>
                  )}
                </td>
                <td>
                  <a className="cc-lien-voir cc-pub-voir" href={lien}>
                    Voir<span className="cc-pub-sr"> : {l.titre}</span>
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
