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

/**
 * Sous-domaines et sites EXCLUS, même s'ils sont sous un domaine de la liste : contenus déposés par des tiers
 * (`data.gouv.fr`), annuaires et registres qui nomment des sociétés ou des dirigeants. Un sous-domaine d'un
 * domaine exclu l'est aussi.
 *
 * ⚠️ Ils ne sont PAS passés aux outils web en `blocked_domains` : l'API n'accepte pas `blocked_domains` EN PLUS
 * d'`allowed_domains`, et la liste autorisée est ce qui borne la recherche. Le contrôle seul fait donc foi
 * (`hoteAutorise` / `domaineAutorise`, appelés par `controle.ts` sur l'adresse de chaque preuve).
 */
export const DOMAINES_EXCLUS: readonly string[] = [
  "data.gouv.fr",
  "api.gouv.fr",
  "annuaire-entreprises.data.gouv.fr",
  "recherche-entreprises.api.gouv.fr",
  "lannuaire.service-public.fr",
  "annuaire.service-public.fr",
  "societe.com",
  "pappers.fr",
  "infogreffe.fr",
  "verif.com",
  "manageo.fr",
  "societeinfo.com",
  "kompass.com",
  "pagesjaunes.fr",
  "linkedin.com",
  "bodacc.fr",
];

/** Tout hôte dont une étiquette commence par « annuaire » ou contient « entreprise(s) » est un annuaire. */
const MOTIF_ANNUAIRE = /(^|\.)(annuaire|lannuaire)[a-z0-9-]*(\.|$)|(^|[.-])entreprises?([.-]|$)/;

function estExclu(hote: string): boolean {
  return (
    DOMAINES_EXCLUS.some((d) => hote === d || hote.endsWith(`.${d}`)) || MOTIF_ANNUAIRE.test(hote)
  );
}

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
  if (estExclu(h)) return null;
  const ok = DOMAINES_AUTORISES.some((d) => h === d || h.endsWith(`.${d}`));
  return ok ? h : null;
}

/** https seulement ; domaine exact ou sous-domaine d'un domaine de la liste. */
export function domaineAutorise(url: string): boolean {
  return hoteAutorise(url) !== null;
}

/**
 * Organismes, par domaine (table à nous ; du plus précis au plus large). Le texte que le modèle donne pour
 * « organisme » est IGNORÉ : ce qui s'affiche se déduit du domaine de la page lue.
 */
const ORGANISMES: ReadonlyArray<readonly [string, string]> = [
  ["insee.fr", "Insee"],
  ["francetravail.fr", "France Travail"],
  ["francetravail.org", "France Travail"],
  ["urssaf.fr", "Urssaf"],
  ["urssaf.org", "Urssaf"],
  ["cci.fr", "CCI"],
  ["artisanat.fr", "Chambre de métiers et de l'artisanat"],
  ["banque-france.fr", "Banque de France"],
  ["gouv.fr", "Services de l'État"],
];

/** Organisme déduit de l'adresse (https, domaine autorisé et non exclu), sinon `null`. */
export function organismeDepuisUrl(url: string): string | null {
  const h = hoteAutorise(url);
  if (h === null) return null;
  for (const [d, nom] of ORGANISMES) if (h === d || h.endsWith(`.${d}`)) return nom;
  return null;
}
