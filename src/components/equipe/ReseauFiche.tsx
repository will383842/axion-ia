import { Link } from "@/i18n/navigation";
import { nomsRegions, villesPhares } from "@/lib/equipe/villes-phares";
import { CATEGORIES, type Categorie } from "@/lib/equipe";
import type { PointCarte } from "@/lib/equipe/geo";
import type { DonneesCarte } from "./carte-donnees";
import { jetonsDe, varCss } from "./couleurs-categorie";
import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import type { CompteurCarte, LegendeCarte, RepereCarte } from "@/components/carte-france/types";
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
  const reperes: RepereCarte[] = avecMembres
    ? metropole.flatMap((a) => {
        const cat = a.personnes[0]?.categorie;
        if (!cat) return [];
        return [
          {
            id: a.ancre,
            x: a.centre.x,
            y: a.centre.y,
            libelle: a.libelle,
            forme: CATEGORIES[cat].forme,
            couleur: varCss(jetonsDe(cat).forme),
            taille: 46,
            infobulle: false,
          },
        ];
      })
    : villes.flatMap((v) =>
        v.point
          ? [
              {
                id: v.slug,
                x: v.point.x,
                y: v.point.y,
                libelle: v.nom,
                etat: ville && v.nom === ville ? ("present" as const) : ("neutre" as const),
                taille: ville && v.nom === ville ? 28 : 18,
                infobulle: false,
              },
            ]
          : [],
      );
  const compteurs: CompteurCarte[] =
    avecMembres && carte
      ? [
          { libelle: carte.total > 1 ? "personnes" : "personne", valeur: carte.total },
          { libelle: categories.length > 1 ? "rôles" : "rôle", valeur: categories.length },
          {
            libelle: carte.regions.length > 1 ? "régions" : "région",
            valeur: carte.regions.length,
          },
        ]
      : [
          { libelle: "villes", valeur: villes.length },
          { libelle: "régions", valeur: regions.length },
        ];
  const legende: LegendeCarte[] = avecMembres
    ? [
        ...categories.map(({ categorie }) => ({
          libelle: LIBELLES_LEGENDE[categorie],
          forme: CATEGORIES[categorie].forme,
          couleur: varCss(jetonsDe(categorie).forme),
        })),
        ...(ici ? [{ libelle: "Vous êtes ici", ici: true }] : []),
      ]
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
      <CarteFranceUnique
        titre="Carte de France : les villes où Axion-IA.com intervient"
        fond="transparent"
        taille="moyenne"
        reperes={reperes}
        ici={
          ici
            ? { x: ici.x, y: ici.y, ...(prenom ? { etiquette: `${prenom} · vous êtes ici` } : {}) }
            : null
        }
        compteurs={compteurs}
        legende={legende}
        enPlus={
          <p className="mt-4">
            <Link href="/implantations" className="lt">
              Toutes les implantations d&apos;Axion-IA.com
              <Fleche />
            </Link>
          </p>
        }
      />
    </SectionPersonne>
  );
}
