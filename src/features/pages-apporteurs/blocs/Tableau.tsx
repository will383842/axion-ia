/** Tableau « commission seule » (calculé) et tableau de critères (écrit dans le contenu). */
import { lignesTableau, type ChiffresPages } from "../chiffres";

export function TableauCommission({
  legende,
  notes,
  c,
}: {
  legende: string;
  notes: ReadonlyArray<string>;
  c: ChiffresPages;
}) {
  const lignes = lignesTableau(c);
  const plus = Math.max(...lignes.map((l) => l.nombre));
  return (
    <>
      <table className="aa-table">
        <caption>{legende}</caption>
        <thead>
          <tr>
            <th scope="col">Journées</th>
            <th scope="col">Calcul</th>
            <th scope="col">Commission</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.nombre}>
              <th scope="row">{l.nombre}</th>
              <td>{l.calcul}</td>
              <td>
                {l.total}
                <svg
                  className="aa-barre"
                  viewBox="0 0 100 8"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <rect
                    width={(100 * l.nombre) / plus}
                    height="8"
                    rx="2"
                    className="aa-f-terracotta"
                  />
                </svg>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="aa-notes">
        {notes.map((n) => (
          <p key={n}>{n}</p>
        ))}
      </div>
    </>
  );
}

/** Au téléphone, chaque ligne devient une fiche ; les rôles gardent le tableau aux lecteurs d'écran. */
export function TableauCriteres({
  entetes,
  lignes,
}: {
  entetes: ReadonlyArray<string>;
  lignes: ReadonlyArray<ReadonlyArray<string>>;
}) {
  return (
    <table className="aa-table aa-table--fiches" role="table">
      <thead role="rowgroup">
        <tr role="row">
          {entetes.map((e) => (
            <th key={e} scope="col" role="columnheader">
              {e}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {lignes.map((l) => (
          <tr key={l.join("|")} role="row">
            {l.map((x, i) =>
              i === 0 ? (
                <th key={i} scope="row" role="rowheader">
                  {x}
                </th>
              ) : (
                <td key={i} role="cell" data-entete={entetes[i]}>
                  {x}
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
