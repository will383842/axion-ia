// Textes écrits d'une campagne arrêtée : ils restent à lire. Aucune approbation ici.

import Link from "next/link";
import { cleFiche, lienFiche } from "../liens";
import { ecritIlYa, type FicheARelire } from "./donnees";

export function CampagnesArretees({
  adminPrefix,
  fiches,
  maintenant,
}: {
  adminPrefix: string;
  fiches: ReadonlyArray<FicheARelire>;
  maintenant: Date;
}) {
  if (fiches.length === 0) return null;
  return (
    <section aria-labelledby="titre-campagnes-arretees">
      <h2 id="titre-campagnes-arretees">
        Campagnes <em>arrêtées</em>
      </h2>
      <p className="cc-meta">
        Textes écrits dont la campagne a été arrêtée pendant leur réécriture. Vous pouvez les lire ;
        ils ne se publient pas d&apos;ici.
      </p>
      <ul className="cc-liste cc-relire-liste">
        {fiches.map((f) => (
          <li key={f.jobId} className="cc-ligne">
            <div>
              <h3 className="cc-une-ligne" title={f.titre}>
                {f.titre}
              </h3>
              <p className="cc-meta">
                {f.campagne ? `campagne ${f.campagne}` : "sans campagne"} · écrit{" "}
                {ecritIlYa(f.creeLe, maintenant)}
              </p>
            </div>
            <div className="cc-act">
              <Link
                className="cc-btn cc-btn-s cc-sm cc-relire-btn"
                href={lienFiche(adminPrefix, cleFiche("j", f.jobId))}
              >
                Lire<span className="cc-sr"> « {f.titre} »</span>
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
