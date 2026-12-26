/**
 * Simulateur sans JavaScript : dix boutons radio, et le CSS (`:checked`) montre la ligne calculée sur le serveur.
 * Jamais de total mêlant les deux commissions, jamais « par mois » ni « par an », rien n'est gardé.
 */
import { Fragment } from "react";

import { NOMBRES_DU_SIMULATEUR, euros, type ChiffresPages } from "../chiffres";

export function Simulateur({
  etiquette,
  notes,
  c,
}: {
  etiquette: string;
  notes: ReadonlyArray<string>;
  c: ChiffresPages;
}) {
  if (!c.affiches) return null;
  return (
    <div className="aa-sim">
      <p className="aa-etq">{etiquette}</p>
      <fieldset>
        <legend>Journées IA payées</legend>
        {/* Boutons, libellés et résultats sont frères : le CSS choisit la ligne avec `:checked ~`. */}
        <div className="aa-sim-z">
          {NOMBRES_DU_SIMULATEUR.map((n) => (
            <Fragment key={n}>
              <input type="radio" name="aa-sim" id={`aa-sim-${n}`} defaultChecked={n === 1} />
              <label htmlFor={`aa-sim-${n}`}>{n}</label>
            </Fragment>
          ))}
          {NOMBRES_DU_SIMULATEUR.map((n) => (
            <p key={n} className={`aa-sim-r aa-sim-r${n}`}>
              {euros(n * c.commissionEur)}&nbsp;HT, à titre indicatif, selon le contrat, due quand
              le client a payé.
            </p>
          ))}
        </div>
      </fieldset>
      <div className="aa-notes">
        {notes.map((n) => (
          <p key={n}>{n}</p>
        ))}
      </div>
    </div>
  );
}
