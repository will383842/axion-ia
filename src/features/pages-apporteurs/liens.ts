/** Liste fermée des cibles permises, et adresses des pages. Aucun lien vers `/apporteur-affaires/commissions` ni `/video`. */
export const PREFIXE_GUIDE = "/fr/devenir-commercial-ia/guide";

export const LIENS_SITE: ReadonlySet<string> = new Set([
  "/fr/devenir-commercial-ia",
  "/fr/apporteur-affaires",
  "/fr/journee-ia",
  "/fr/cas-concrets",
  "/fr/equipe/williams",
  "/fr/implantations",
]);

export const DOMAINES_OFFICIELS: ReadonlyArray<string> = [
  "urssaf.fr",
  "service-public.fr",
  "service-public.gouv.fr",
  "formalites.entreprises.gouv.fr",
  "inpi.fr",
  "entreprises.gouv.fr",
  "lassuranceretraite.fr",
  "legifrance.gouv.fr",
  "orias.fr",
  "impots.gouv.fr",
  "francetravail.fr",
  "code.travail.gouv.fr",
  "insee.fr",
  "economie.gouv.fr",
  "cnil.fr",
  "associations.gouv.fr",
  "collectivites-locales.gouv.fr",
  "justice.gouv.fr",
];

export function estOfficiel(adresse: string): boolean {
  let u: URL;
  try {
    u = new URL(adresse);
  } catch {
    return false;
  }
  return (
    u.protocol === "https:" &&
    DOMAINES_OFFICIELS.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`))
  );
}

export const cheminPage = (slug: string): string => `${PREFIXE_GUIDE}/${slug}`;

export const hrefAppel = (depuis: string): string => `/fr/appel/apporteur?depuis=${depuis}`;
