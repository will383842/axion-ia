/**
 * Un point par région, posé sur LA carte de référence (usages « regions » et « presence »). Même structure que le
 * point d'une personne (`NoyauCarte`, feuille `carte-personnes-css`) : lien de 44 px à la souris et au clavier,
 * petite fiche au survol, au focus et au premier appui, nom sans chevauchement, gestes et zoom identiques.
 *
 * Composant serveur, aucun JavaScript. `data-amas` : l'îlot de zoom écarte deux cibles qui se recouvrent.
 */
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";

import type { PointZoom } from "./zoom-logique";

export interface PointRegionCarte {
  slug: string;
  nom: string;
  x: number;
  y: number;
  /** `present` : disque plein ; `libre` : anneau ; `neutre` : disque crème, aucune affirmation. */
  etat: "present" | "libre" | "neutre";
  /** Ex. « déjà présent » ; absent = rien n'est affirmé. */
  libelleEtat?: string | undefined;
  /** Page de la région. */
  href: string;
  /** Personnes de la région, en liens dans la petite fiche (les premières seulement). */
  personnes?: ReadonlyArray<{ slug: string; texte: string; href: string }> | undefined;
}

/** Demi-cible d'un point (44 px) : deux points voisins ne se recouvrent jamais sous le doigt. */
const RAYON_CIBLE_PX = 22;
/** Au-delà, la petite fiche renvoie à la page de la région (la liste complète est au pied de la carte). */
const PERSONNES_MAX = 3;

const pct = (v: number, total: number) => `${((v / total) * 100).toFixed(2)}%`;

const FOND: Readonly<Record<PointRegionCarte["etat"], string>> = {
  present: "var(--s, var(--color-pep-or))",
  libre: "var(--color-ink)",
  neutre: "var(--color-carte-creme)",
};

function MarqueRegion({ etat }: { etat: PointRegionCarte["etat"] }) {
  const libre = etat === "libre";
  return (
    <svg className="mk" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle
        cx="12"
        cy="12"
        r="9"
        style={{
          fill: FOND[etat],
          stroke: libre ? "var(--color-carte-creme)" : "var(--color-ink)",
        }}
        strokeWidth="2.5"
        strokeDasharray={libre ? "4 3" : undefined}
      />
    </svg>
  );
}

export function PointsRegions({
  regions,
  idCarte,
}: {
  regions: ReadonlyArray<PointRegionCarte>;
  /** Préfixe des identifiants : deux cartes sur une page ne se mélangent pas. */
  idCarte: string;
}) {
  return (
    <>
      {regions.map((r) => {
        const px = (r.x / LARGEUR_CARTE) * 100;
        const py = (r.y / HAUTEUR_CARTE) * 100;
        const id = `${idCarte}-rg-${r.slug}`;
        const nom = r.libelleEtat ? `${r.nom} : ${r.libelleEtat}` : r.nom;
        const montrees = (r.personnes ?? []).slice(0, PERSONNES_MAX);
        return (
          <span
            key={r.slug}
            style={{ display: "contents" }}
            data-amas=""
            data-x={r.x}
            data-y={r.y}
            data-rayon={RAYON_CIBLE_PX}
          >
            <div
              className={`pt ${py > 55 ? "up" : "dn"} ${px > 45 ? "g" : "d"}`}
              data-role="region"
              data-point={r.slug}
              data-repere={r.slug}
              data-repere-etat={r.etat}
              data-fiche=""
              style={{
                left: pct(r.x, LARGEUR_CARTE),
                top: pct(r.y, HAUTEUR_CARTE),
                ["--px" as string]: px.toFixed(2),
              }}
            >
              <a className="dot souris" href={r.href} aria-label={nom} aria-describedby={id}>
                <MarqueRegion etat={r.etat} />
              </a>
              <input type="radio" name={`${idCarte}-point`} id={`${id}-r`} className="tact-r" />
              <label htmlFor={`${id}-r`} className="dot tact">
                <span className="sr-only">{nom}</span>
                <MarqueRegion etat={r.etat} />
              </label>
              <span className={px > 75 ? "vl vl-l" : "vl"} aria-hidden="true">
                {r.nom}
              </span>
              <div className="fiche m" id={id}>
                <span className="fi-n">{r.nom}</span>
                {r.libelleEtat ? (
                  <span className="fi-v">
                    {r.libelleEtat.charAt(0).toUpperCase() + r.libelleEtat.slice(1)}
                  </span>
                ) : null}
                {montrees.map((p) => (
                  <a key={p.slug} className="voir" href={p.href}>
                    {p.texte}
                  </a>
                ))}
                <a className="voir" href={r.href}>
                  Voir la page de la région <span aria-hidden="true">→</span>
                </a>
              </div>
            </div>
          </span>
        );
      })}
    </>
  );
}

/** Les mêmes régions pour l'îlot de zoom (place de chaque point à chaque palier). */
export const pointsZoomRegions = (regions: ReadonlyArray<PointRegionCarte>): PointZoom[] =>
  regions.map((r) => ({ id: r.slug, x: r.x, y: r.y, lieu: r.nom }));
