// Tableau des articles publiés (Server Component, aucun JavaScript client).
import { CLASSE_FAMILLE, LIBELLE_FAMILLE } from "../famille";
import { cleFiche, lienFiche } from "../liens";
import type { LignePubliee } from "./lire-publies";

const FORMAT_DATE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const FORMAT_NOMBRE = new Intl.NumberFormat("fr-FR");

export function Tableau({
  adminPrefix,
  lignes,
}: {
  adminPrefix: string;
  lignes: ReadonlyArray<LignePubliee>;
}) {
  if (lignes.length === 0) {
    return <p className="cc-info">Aucun article publié pour ce filtre.</p>;
  }
  return (
    <table className="cc-pub-tableau">
      <caption>Articles publiés, du plus récent au plus ancien</caption>
      <thead>
        <tr>
          <th scope="col">Article</th>
          <th scope="col">Type</th>
          <th scope="col">Publié le</th>
          <th scope="col">Vues</th>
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
              <th scope="row">{l.titre}</th>
              <td>
                <span className={`cc-tag ${CLASSE_FAMILLE[l.famille]}`}>
                  {LIBELLE_FAMILLE[l.famille]}
                </span>
              </td>
              <td>
                <time dateTime={l.publishedAt.toISOString()}>
                  {FORMAT_DATE.format(l.publishedAt)}
                </time>
              </td>
              <td>{FORMAT_NOMBRE.format(l.vues)}</td>
              <td>
                <a className="cc-btn cc-btn-s cc-sm cc-pub-voir" href={lien}>
                  Voir<span className="cc-pub-sr"> : {l.titre}</span>
                </a>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
