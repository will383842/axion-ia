import { getVillesCoreByDepartement } from "@/content/villes/core";
import { CONTOURS_DEPARTEMENTS, pointDansContour } from "@/lib/carte-france/zoom-departement";

/** Distance minimale (repère du contour, cadre de 200) entre deux étiquettes de ville. */
const DISTANCE_ETIQUETTE = 40;

/** Largeur de rendu (px) la plus étroite prévue pour la carte : les étiquettes y doivent déjà tenir sans se toucher. */
const LARGEUR_RENDU_MIN_PX = 240;
/** Hauteur d'une étiquette (px) et marge de respiration entre deux étiquettes. */
const HAUTEUR_ETIQUETTE_PX = 28;
const MARGE_ETIQUETTE_PX = 6;

/** Largeur estimée (px) d'une étiquette : ~8,5 px par caractère (15 px gras) + 20 px de remplissage. */
export function largeurEtiquettePx(nom: string): number {
  return Math.ceil(nom.length * 8.5 + 20);
}

/**
 * Vrai si les rectangles de deux étiquettes (centrées sur leur point, même décalage vertical) se chevauchent
 * à la plus petite largeur de rendu. Valable pour toute ville : la première posée (la ville principale) gagne.
 */
export function etiquettesSeChevauchent(
  a: { nom: string; x: number; y: number },
  b: { nom: string; x: number; y: number },
  largeurCadre = 216,
): boolean {
  const pxParUnite = LARGEUR_RENDU_MIN_PX / largeurCadre;
  const dx = Math.abs(a.x - b.x) * pxParUnite;
  const dy = Math.abs(a.y - b.y) * pxParUnite;
  const demiLarg = (largeurEtiquettePx(a.nom) + largeurEtiquettePx(b.nom)) / 2 + MARGE_ETIQUETTE_PX;
  return dx < demiLarg && dy < HAUTEUR_ETIQUETTE_PX + MARGE_ETIQUETTE_PX;
}

/** Une ville de la carte d'un département (nom, position dans le repère du contour). */
export interface VilleDeCarte {
  nom: string;
  x: number;
  y: number;
  ici: boolean;
  /** Vrai si la ville a son étiquette sur la carte (les villes trop proches d'une autre ne gardent que leur point). */
  etiquette: boolean;
}

/** Code de département normalisé (« 1 » → « 01 »), sinon `null`. */
function codeNormal(code: string | null | undefined): string | null {
  const c = (code ?? "").trim().toUpperCase();
  const n = /^\d$/.test(c) ? `0${c}` : c;
  return n in CONTOURS_DEPARTEMENTS ? n : null;
}

/** Vrai si le département a un contour dessiné (métropole). */
export function aUnContour(code: string | null | undefined): boolean {
  return codeNormal(code) !== null;
}

/**
 * Les villes les plus peuplées du département (données du site), plus la ville choisie par la personne.
 * Sans ville choisie : aucune ville (la ville masquée reste masquée). `max` villes au plus, la ville
 * choisie comprise et en premier.
 */
export function villesDuDepartement(
  code: string | null | undefined,
  villeChoisie: string | null | undefined,
  max = 5,
): VilleDeCarte[] {
  const dep = codeNormal(code);
  const choisie = (villeChoisie ?? "").trim();
  if (!dep || choisie === "") return [];
  const toutes = [...getVillesCoreByDepartement(dep)].sort(
    (a, b) => b.population - a.population || a.slug.localeCompare(b.slug),
  );
  const ici = toutes.find((v) => v.nameFr.toLowerCase() === choisie.toLowerCase());
  const autres = toutes.filter((v) => v !== ici);
  const largeurCadre = CONTOURS_DEPARTEMENTS[dep]!.w + 16;
  const retenues: VilleDeCarte[] = [];
  for (const v of [...(ici ? [ici] : []), ...autres].slice(0, max)) {
    const pt = pointDansContour(dep, v.geo.lat, v.geo.lon);
    if (!pt) continue;
    // Une étiquette par zone : une ville à moins de DISTANCE_ETIQUETTE d'une étiquette déjà posée n'a que son point.
    const libre = retenues.every(
      (r) =>
        !r.etiquette ||
        (Math.hypot(r.x - pt.x, r.y - pt.y) >= DISTANCE_ETIQUETTE &&
          !etiquettesSeChevauchent(r, { nom: v.nameFr, ...pt }, largeurCadre)),
    );
    retenues.push({ nom: v.nameFr, ...pt, ici: v === ici, etiquette: libre });
  }
  return retenues;
}

/**
 * Contour simplifié d'un département (SVG, aucun JavaScript) avec ses villes en étiquettes posées
 * en pourcentage du cadre. Décoratif : `aria-hidden` (les villes sont aussi dites en pilules).
 * `etiquettes` faux : le contour seul (tuile du héros).
 */
export function CarteDepartement({
  departement,
  villes = [],
  etiquettes = true,
  classe = "",
}: {
  departement: string | null | undefined;
  villes?: ReadonlyArray<VilleDeCarte>;
  etiquettes?: boolean;
  classe?: string;
}) {
  const dep = codeNormal(departement);
  if (!dep) return null;
  const c = CONTOURS_DEPARTEMENTS[dep];
  if (!c) return null;
  const marge = 8;
  const w = c.w + marge * 2;
  const h = c.h + marge * 2;
  return (
    <div className={`cdep${classe ? ` ${classe}` : ""}`} aria-hidden="true">
      <svg
        viewBox={`${-marge} ${-marge} ${w} ${h}`}
        width={w}
        height={h}
        focusable="false"
        className="cdep-svg"
      >
        <path d={c.p} className="cdep-forme" />
        {villes.map((v) => (
          <circle
            key={v.nom}
            cx={v.x}
            cy={v.y}
            r={v.ici ? 6 : 3.5}
            className={v.ici ? "cdep-ici" : "cdep-pt"}
          />
        ))}
      </svg>
      {etiquettes
        ? villes
            .filter((v) => v.etiquette)
            .map((v) => (
              <span
                key={v.nom}
                className={v.ici ? "cdep-nom cdep-nom-ici" : "cdep-nom"}
                style={{
                  left: `${(((v.x + marge) / w) * 100).toFixed(1)}%`,
                  top: `${(((v.y + marge) / h) * 100).toFixed(1)}%`,
                }}
              >
                {v.nom}
              </span>
            ))
        : null}
    </div>
  );
}
