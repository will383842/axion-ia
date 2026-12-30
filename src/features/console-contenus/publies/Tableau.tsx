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
  mesurees,
  vide = "Aucun article publié pour ce filtre",
}: {
  adminPrefix: string;
  lignes: ReadonlyArray<LignePubliee>;
  mesurees: boolean;
  vide?: string | undefined;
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
        <caption className="cc-pub-sr">Articles publiés, du plus récent au plus ancien</caption>
        <thead>
          <tr>
            <th scope="col">Article</th>
            <th scope="col">Type</th>
            <th scope="col">Publié le</th>
            <th scope="col">Visites</th>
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
                  {mesurees ? (
                    <b>{FORMAT_NOMBRE.format(l.vues)}</b>
                  ) : (
                    <span title="Visites pas encore mesurées">
                      <span aria-hidden="true">—</span>
                      <span className="cc-pub-sr">pas encore mesurées</span>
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
