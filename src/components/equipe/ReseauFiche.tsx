import type * as React from "react";
import { Link } from "@/i18n/navigation";
import { nomsRegions, villesPhares } from "@/lib/equipe/villes-phares";
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";
import { CATEGORIES, type Categorie } from "@/lib/equipe";
import type { PointCarte } from "@/lib/equipe/geo";
import type { DonneesCarte } from "./carte-donnees";
import { jetonsDe, varCss } from "./couleurs-categorie";
import { FormeCategorie } from "./FormeCategorie";
import { FOND_FRANCE_PATH } from "./fond-france";
import { Fleche, SectionPersonne } from "./SectionPersonne";

/**
 * « Axion-IA.com partout en France » (maquette v4, section sombre à carte pointillée et grands
 * chiffres). Composant propre à la fiche (la carte des membres du hub, `CarteFrance`, n'est pas touchée) :
 * le contour de la France, les villes où Axion-IA.com intervient (celles qui ont une page), les
 * chiffres comptés sur ces mêmes listes. Serveur seulement, aucun JavaScript, aucun nom de personne.
 */
/** Libellés de la légende : ce que dit la maquette, pas les libellés internes du hub. */
const LIBELLES_LEGENDE: Readonly<Record<Categorie, string>> = {
  direction: "Équipe Axion-IA.com",
  apporteur: "Collaborateurs et collaboratrices",
  developpeur: "Développeurs et développeuses",
  "specialiste-ia": "Formateurs et formatrices",
  partenaire: "Partenaires",
};

/** Position en pour cent de la carte : les repères sont des éléments HTML, à taille fixe (comme la maquette). */
function positionCss(p: PointCarte): React.CSSProperties {
  const pct = (v: number, max: number) =>
    `${Math.min(100, Math.max(0, (v / max) * 100)).toFixed(1)}%`;
  return {
    "--x": pct(p.x, LARGEUR_CARTE),
    "--y": pct(p.y, HAUTEUR_CARTE),
    // Même position en nombre (0 à 1) : l'étiquette du téléphone reste à 8 px des bords de la carte.
    "--xn": Math.min(1, Math.max(0, p.x / LARGEUR_CARTE)).toFixed(3),
  } as React.CSSProperties;
}

export function ReseauFiche({
  ville,
  prenom,
  carte,
  ici,
}: {
  ville?: string | undefined;
  /** Prénom de la personne : l'étiquette « Prénom · vous êtes ici » au-dessus de son point. */
  prenom?: string | undefined;
  /** Points réels de la carte des membres (même source que le hub) ; absent ou vide : villes où Axion-IA.com intervient. */
  carte?: DonneesCarte | undefined;
  /** Position de la personne dont on lit la page (ville choisie seulement). */
  ici?: PointCarte | null | undefined;
}) {
  const villes = villesPhares();
  const regions = nomsRegions();
  const avecMembres = Boolean(carte && carte.total > 0);
  if (villes.length === 0 && !avecMembres) return null;
  const metropole = carte ? carte.amas.filter((a) => a.outreMer === null) : [];
  const categories = carte
    ? [...carte.parCategorie].sort(
        (a, b) => CATEGORIES[a.categorie].ordreHub - CATEGORIES[b.categorie].ordreHub,
      )
    : [];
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
            {avecMembres
              ? null
              : villes.map((v) =>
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
          {avecMembres
            ? metropole.map((a) => {
                const cat = a.personnes[0]?.categorie;
                if (!cat) return null;
                return (
                  <span key={a.ancre} className="pt-m" style={positionCss(a.centre)}>
                    <FormeCategorie
                      forme={CATEGORIES[cat].forme}
                      couleur={varCss(jetonsDe(cat).forme)}
                      contour="var(--color-bg)"
                      taille={26}
                    />
                  </span>
                );
              })
            : null}
          {ici ? (
            <span className="pin-ici-h" style={positionCss(ici)}>
              <svg viewBox="0 0 36 36" width="38" height="38" aria-hidden="true" focusable="false">
                <use href="#m-pin" />
              </svg>
            </span>
          ) : null}
          {ici && prenom ? (
            <span className="ici-l" aria-hidden="true" style={positionCss(ici)}>
              {prenom} · vous êtes ici
            </span>
          ) : null}
        </div>
        <div className="rt">
          <dl
            className={avecMembres ? "rn rn3 dbl" : "rn dbl"}
            aria-label="Axion-IA.com en chiffres"
          >
            {avecMembres && carte ? (
              <>
                <div>
                  <dt>{carte.total > 1 ? "personnes" : "personne"}</dt>
                  <dd>{carte.total}</dd>
                </div>
                <div>
                  <dt>{categories.length > 1 ? "rôles" : "rôle"}</dt>
                  <dd>{categories.length}</dd>
                </div>
                <div>
                  <dt>{carte.regions.length > 1 ? "régions" : "région"}</dt>
                  <dd>{carte.regions.length}</dd>
                </div>
              </>
            ) : (
              <>
                <div>
                  <dt>villes</dt>
                  <dd>{villes.length}</dd>
                </div>
                <div>
                  <dt>régions</dt>
                  <dd>{regions.length}</dd>
                </div>
              </>
            )}
          </dl>
          {avecMembres ? (
            <ul className="leg dbl" aria-label="Légende de la carte">
              {categories.map(({ categorie }) => (
                <li key={categorie}>
                  <FormeCategorie
                    forme={CATEGORIES[categorie].forme}
                    couleur={varCss(jetonsDe(categorie).forme)}
                    contour="var(--color-bg)"
                    taille={20}
                  />
                  {LIBELLES_LEGENDE[categorie]}
                </li>
              ))}
              {ici ? (
                <li>
                  <svg
                    viewBox="0 0 36 36"
                    width="30"
                    height="30"
                    aria-hidden="true"
                    focusable="false"
                    className="pin-ici-u"
                  >
                    <use href="#m-pin" />
                  </svg>
                  Vous êtes ici
                </li>
              ) : null}
            </ul>
          ) : null}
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
