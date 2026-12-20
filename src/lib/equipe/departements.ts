import { REGIONS } from "@/content/regions";
import { DEPARTEMENTS_REF } from "@/lib/carte-france/referentiel";

/**
 * Noms des départements français (module PUR), pour écrire « l'Isère » et jamais « département 38 ».
 * 101 entrées : métropole (Corse comprise) et outre-mer (971, 972, 973, 974, 976), les mêmes codes
 * que les chefs-lieux de `geo.ts`. Un code inconnu n'est jamais deviné : `null`.
 */
export const NOMS_DEPARTEMENTS: Readonly<Record<string, string>> = Object.fromEntries(
  DEPARTEMENTS_REF.map((d) => [d.code, d.nomAvecArticle]),
);

/** Le nom (avec article : « l'Isère », « la Savoie », « Paris ») d'un code de département, sinon `null`. */
export function nomDepartement(code: string | null | undefined): string | null {
  const c = (code ?? "").trim().toUpperCase();
  const normal = /^\d$/.test(c) ? `0${c}` : c;
  return Object.prototype.hasOwnProperty.call(NOMS_DEPARTEMENTS, normal)
    ? (NOMS_DEPARTEMENTS[normal] ?? null)
    : null;
}

/** « dans l'Isère », « dans la Savoie », « à Paris », « en Guyane » ; code inconnu : `null`. */
export function localiserDansDepartement(code: string | null | undefined): string | null {
  const nom = nomDepartement(code);
  if (!nom) return null;
  if (nom === "Paris" || nom === "La Réunion" || nom === "Mayotte") return `à ${nom}`;
  if (nom === "la Guadeloupe" || nom === "la Martinique" || nom === "la Guyane") {
    return `en ${nom.slice(3)}`;
  }
  return `dans ${nom}`;
}

/**
 * « du Rhône », « de l'Isère », « de la Savoie », « des Alpes-Maritimes », « de Paris » : la forme
 * qui suit « de » devant un nom de département ; code inconnu : `null`.
 */
export function duDepartement(code: string | null | undefined): string | null {
  const nom = nomDepartement(code);
  if (!nom) return null;
  if (/^le /.test(nom)) return `du ${nom.slice(3)}`;
  if (/^les /.test(nom)) return `des ${nom.slice(4)}`;
  return `de ${nom}`;
}

/** Nom d'un département sans article (« la Loire-Atlantique » → « Loire-Atlantique ») ; code inconnu : `null`. */
export function nomDepartementSansArticle(code: string | null | undefined): string | null {
  const nom = nomDepartement(code);
  return nom ? nom.replace(/^(le |la |les |l')/, "") : null;
}

/** Nom de la région d'un code de département (« Pays de la Loire »), sinon `null` : jamais deviné. */
export function nomRegionDuDepartement(code: string | null | undefined): string | null {
  const c = (code ?? "").trim().toUpperCase();
  if (nomDepartement(c) === null) return null;
  const normal = /^\d$/.test(c) ? `0${c}` : c;
  return REGIONS.find((r) => r.departements.includes(normal))?.nameFr ?? null;
}

/**
 * Libellé visible d'un lieu : « Nantes, Loire-Atlantique (44), Pays de la Loire ». Département ou
 * région inconnus : ils sont omis, jamais inventés. Jamais de rue. Ville égale au département
 * (Paris) : « Paris (75), Île-de-France ».
 */
export function libelleLieuComplet(ville: string, departement: string | null | undefined): string {
  const nom = nomDepartementSansArticle(departement);
  if (!nom) return ville;
  const code = (departement ?? "").trim().toUpperCase();
  const region = nomRegionDuDepartement(departement);
  const memeNom = nom.toLowerCase() === ville.trim().toLowerCase();
  const tete = memeNom ? `${ville} (${code})` : `${ville}, ${nom} (${code})`;
  return region ? `${tete}, ${region}` : tete;
}

/** « (Loire-Atlantique, Pays de la Loire) » pour `llms.txt` ; `null` si le département est inconnu. */
export function precisionLieu(
  departement: string | null | undefined,
  ville?: string | null,
): string | null {
  const nom = nomDepartementSansArticle(departement);
  if (!nom) return null;
  const region = nomRegionDuDepartement(departement);
  // Ville = nom du département (Paris) : « (Île-de-France) », jamais « Paris (Paris, Île-de-France) ».
  const memeNom = !!ville && nom.toLowerCase() === ville.trim().toLowerCase();
  if (memeNom) return region ? `(${region})` : null;
  return region ? `(${nom}, ${region})` : `(${nom})`;
}
