import { Link } from "@/i18n/navigation";
import { nomsRegions, villesPhares } from "@/lib/equipe/villes-phares";
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";
import { FOND_FRANCE_PATH } from "./fond-france";
import { Fleche, SectionPersonne } from "./SectionPersonne";

/**
 * « Axion-IA.com partout en France » (maquette v4, section sombre à carte pointillée et grands
 * chiffres). Composant propre à la fiche (la carte des membres du hub, `CarteFrance`, n'est pas touchée) :
 * le contour de la France, les villes où Axion-IA.com intervient (celles qui ont une page), les
 * chiffres comptés sur ces mêmes listes. Serveur seulement, aucun JavaScript, aucun nom de personne.
 */
export function ReseauFiche({ ville }: { ville?: string | undefined }) {
  const villes = villesPhares();
  const regions = nomsRegions();
  if (villes.length === 0) return null;
  return (
    <SectionPersonne
      id="partout-en-france"
      titre={
        <>
          Axion-IA.com{" "}
          <span className="hl">
            partout
            <svg
              className="hlm"
              viewBox="0 0 200 20"
              preserveAspectRatio="none"
              aria-hidden="true"
              focusable="false"
            >
              <path vectorEffect="non-scaling-stroke" d="M4 12C40 6 90 16 140 9s46 2 56 3" />
            </svg>
          </span>{" "}
          en France
        </>
      }
      fond="nuit"
      classe="res"
      enTete={<p className="chap">Axion-IA.com répond aux demandes partout en France.</p>}
    >
      <figure className="rg2">
        <div className="cf">
          <svg
            viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
            className="cm-svg"
            role="img"
            aria-label="Carte de France : les villes où Axion-IA.com intervient"
          >
            <defs>
              <pattern id="fiche-pts" width="14" height="14" patternUnits="userSpaceOnUse">
                <circle cx="7" cy="7" r="2.2" className="frd" />
              </pattern>
            </defs>
            <path d={FOND_FRANCE_PATH} className="frl" />
            <path d={FOND_FRANCE_PATH} fill="url(#fiche-pts)" />
            {villes.map((v) =>
              v.point ? (
                <circle
                  key={v.slug}
                  cx={v.point.x}
                  cy={v.point.y}
                  r={ville && v.nom === ville ? 14 : 9}
                  className={ville && v.nom === ville ? "pin-ici" : "pin"}
                />
              ) : null,
            )}
          </svg>
        </div>
        <div className="rt">
          <dl className="rn" aria-label="Axion-IA.com en chiffres">
            <div>
              <dt>villes</dt>
              <dd>{villes.length}</dd>
            </div>
            <div>
              <dt>régions</dt>
              <dd>{regions.length}</dd>
            </div>
          </dl>
          <p>
            <Link href="/implantations" className="lt">
              Toutes les implantations d&apos;Axion-IA.com
              <Fleche />
            </Link>
          </p>
        </div>
      </figure>
    </SectionPersonne>
  );
}
