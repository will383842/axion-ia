/**
 * P-gsc-12 : quelle propriété Search Console lire, et sous quelle clé ranger. Module PUR.
 *
 * La propriété ACTUELLE (`GSC_PROPERTY_URL`) garde ses adresses, ses clés et ses tables. Une AUTRE
 * propriété exige `SEO_GSC_MULTIPROPRIETE_ENABLED="true"` exact (éteint par défaut) ; sinon elle est
 * indisponible, sans jamais se replier sur la propriété actuelle (cela mélangerait les données).
 * Les tables `gsc_*` restent réservées à l'actuelle : leur colonne `propriete` existe (B3, étape 1)
 * mais la base refuse une autre valeur tant que les clés uniques ne la portent pas.
 */
type Env = Readonly<Record<string, string | undefined>>;

const FORME_PROPRIETE = /^(?:sc-domain:[a-z0-9.-]+|https?:\/\/[^\s]+\/)$/i;

/** Un domaine (`sc-domain:`) ne tient pas compte de la casse ; une adresse avec chemin, si. */
function normaliser(propriete: string): string {
  return /^sc-domain:/i.test(propriete) ? propriete.toLowerCase() : propriete;
}

export function estProprieteActuelle(
  propriete: string | undefined,
  env: Env = process.env,
): boolean {
  if (propriete === undefined) return true;
  const actuelle = env["GSC_PROPERTY_URL"];
  return actuelle !== undefined && normaliser(propriete) === normaliser(actuelle);
}

/** `siteUrl` à envoyer à Google, ou `null` si indisponible. */
export function resoudreSiteUrl(
  demandee: string | undefined,
  env: Env = process.env,
): string | null {
  const actuelle = env["GSC_PROPERTY_URL"];
  if (estProprieteActuelle(demandee, env)) return actuelle ? normaliser(actuelle) : null;
  if (env["SEO_GSC_MULTIPROPRIETE_ENABLED"] !== "true") return null;
  return demandee && FORME_PROPRIETE.test(demandee) ? normaliser(demandee) : null;
}

/** Clé de stockage : inchangée pour la propriété actuelle, suffixée pour une autre. */
export function cleParPropriete(
  cle: string,
  propriete: string | undefined,
  env: Env = process.env,
): string {
  if (propriete === undefined || estProprieteActuelle(propriete, env)) return cle;
  return `${cle}:${normaliser(propriete)}`;
}
