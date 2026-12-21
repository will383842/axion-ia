// Fiche locale par département (LOCAL-1, 1.2) : liste blanche des sites que la recherche peut lire.
// Domaines nus, sans schéma. Module PUR.

export const DOMAINES_AUTORISES: readonly string[] = [
  "insee.fr",
  "gouv.fr",
  "francetravail.fr",
  "francetravail.org",
  "urssaf.fr",
  "urssaf.org",
  "cci.fr",
  "artisanat.fr",
  "banque-france.fr",
];

/** Adresse analysée, ou `null` si elle est illisible, trop longue ou n'est pas du https sans identifiants ni port. */
function analyser(url: string): URL | null {
  if (typeof url !== "string" || url.length === 0 || url.length > 250) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  if (u.username !== "" || u.password !== "") return null;
  if (u.port !== "") return null;
  return u;
}

/** Nom d'hôte de l'adresse si elle est acceptable (https), sinon `null`. */
export function hoteAutorise(url: string): string | null {
  const u = analyser(url);
  if (!u) return null;
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  const ok = DOMAINES_AUTORISES.some((d) => h === d || h.endsWith(`.${d}`));
  return ok ? h : null;
}

/** https seulement ; domaine exact ou sous-domaine d'un domaine de la liste. */
export function domaineAutorise(url: string): boolean {
  return hoteAutorise(url) !== null;
}
