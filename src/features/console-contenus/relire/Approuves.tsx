// « Approuvés, en attente de publication » : on lit, on ne décide rien d'ici.

import Link from "next/link";
import { cleFiche, lienFiche } from "../liens";
import type { Approuves as Donnees } from "./lire-approuves";

export function Approuves({ adminPrefix, donnees }: { adminPrefix: string; donnees: Donnees }) {
  if (!donnees.indisponible && donnees.total === 0) return null;
  return (
    <section aria-labelledby="titre-approuves">
      <h2 id="titre-approuves">Approuvés, en attente de publication</h2>
      {donnees.indisponible ? (
        <p role="alert" className="cc-relire-message cc-ko">
          Liste des approuvés indisponible.
        </p>
      ) : (
        <>
          {donnees.total > donnees.lignes.length ? (
            <p className="cc-meta">
              {donnees.lignes.length} affichés sur {donnees.total}.
            </p>
          ) : null}
          <ul className="cc-liste cc-relire-liste">
            {donnees.lignes.map((l) => (
              <li key={l.jobId} className="cc-ligne">
                <div>
                  <h3 className="cc-une-ligne" title={l.titre}>
                    {l.titre}
                  </h3>
                  <p className="cc-meta">{l.raison}</p>
                </div>
                <div className="cc-act">
                  <Link
                    className="cc-btn cc-btn-s cc-sm cc-relire-btn"
                    href={lienFiche(adminPrefix, cleFiche("j", l.jobId))}
                  >
                    Lire<span className="cc-sr"> « {l.titre} »</span>
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
