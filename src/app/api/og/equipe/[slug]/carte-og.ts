// Carte de France de l'image de partage d'un membre de l'équipe : même source que la carte de la fiche
// (`lireCarteCollaborateurs`, fiches publiées et placées uniquement), dessinée en SVG puis rastérisée en PNG
// (Satori lit le PNG de façon sûre). Aucun visage, aucune adresse : un point par ville ou département publié.
// Hors de la route pour garder `route.tsx` lisible ; ne dépend d'aucun composant React.
import { preparerCarte } from "@/components/equipe/carte-donnees";
import { FOND_FRANCE_PATH } from "@/components/equipe/fond-france";
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";
import { lireCarteCollaborateurs } from "@/lib/equipe/carte-source";

/** À partir de ce nombre de collaborateurs publiés, l'image peut l'afficher ; en dessous, aucun nombre. */
export const SEUIL_NOMBRE_AFFICHE = 5;

// hex-ok: image rendue hors Tailwind ; valeurs de la charte (§ 4 et § 5.1).
const PECHE = "#f5e3d8"; // hex-ok: pêche, fond doux brique
const SABLE_PROFOND = "#e6dcc4"; // hex-ok: sable profond, bordure du tracé
const BRIQUE = "#b23f16"; // hex-ok: orange brique, points des autres villes
const MOCHA = "#2a2520"; // hex-ok: mocha, anneau du point de la personne
const OR = "#e5a419"; // hex-ok: or de l'étiquette « collaboratrice à Lyon »
const IVOIRE = "#faf8f3"; // hex-ok: ivoire, liseré des points

export interface DonneesCarteOg {
  /** Points des autres villes publiées (repère 0..LARGEUR_CARTE × 0..HAUTEUR_CARTE). */
  points: ReadonlyArray<{ x: number; y: number }>;
  /** Point de la personne, si sa fiche est placée sur la carte en métropole. */
  sien: { x: number; y: number } | null;
  /** Nombre de personnes placées sur la carte (jamais inventé). */
  total: number;
}

/** Lit la carte publiée ; en cas d'échec (base absente), une carte vide : l'image reste servie. */
export async function lireDonneesCarteOg(slug: string): Promise<DonneesCarteOg> {
  try {
    const { fiches } = await lireCarteCollaborateurs();
    const d = preparerCarte(fiches, []);
    const points: { x: number; y: number }[] = [];
    let sien: { x: number; y: number } | null = null;
    for (const a of d.amas) {
      if (a.outreMer !== null) continue;
      if (a.personnes.some((p) => p.slug === slug)) sien = { x: a.centre.x, y: a.centre.y };
      else points.push({ x: a.centre.x, y: a.centre.y });
    }
    return { points, sien, total: d.total };
  } catch {
    return { points: [], sien: null, total: 0 };
  }
}

/** SVG de la carte : tracé pêche, points brique, point de la personne en or cerclé mocha avec un halo. */
export function svgCarteOg(d: DonneesCarteOg): string {
  const autres = d.points
    .map(
      (p) =>
        `<circle cx="${p.x}" cy="${p.y}" r="21" fill="${BRIQUE}" stroke="${IVOIRE}" stroke-width="6"/>`,
    )
    .join("");
  const sien = d.sien
    ? `<circle cx="${d.sien.x}" cy="${d.sien.y}" r="76" fill="${OR}" fill-opacity="0.32"/>` +
      `<circle cx="${d.sien.x}" cy="${d.sien.y}" r="38" fill="${OR}" stroke="${MOCHA}" stroke-width="9"/>`
    : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}">` +
    `<path d="${FOND_FRANCE_PATH}" fill="${PECHE}" stroke="${SABLE_PROFOND}" stroke-width="5" stroke-linejoin="round"/>` +
    `${autres}${sien}</svg>`
  );
}

export const RAPPORT_CARTE = LARGEUR_CARTE / HAUTEUR_CARTE;
