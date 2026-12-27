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
          {lignesTableau(c).map((l) => (
            <tr key={l.nombre}>
              <th scope="row">{l.nombre}</th>
              <td>{l.calcul}</td>
              <td>{l.total}</td>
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

export function TableauCriteres({
  entetes,
  lignes,
}: {
  entetes: ReadonlyArray<string>;
  lignes: ReadonlyArray<ReadonlyArray<string>>;
}) {
  return (
    <table className="aa-table">
      <thead>
        <tr>
          {entetes.map((e) => (
            <th key={e} scope="col">
              {e}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lignes.map((l) => (
          <tr key={l.join("|")}>
            {l.map((x, i) =>
              i === 0 ? (
                <th key={i} scope="row">
                  {x}
                </th>
              ) : (
                <td key={i}>{x}</td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
