/** Communes du site, pour reconnaître les articles « mot-clé + ville » (P-dc-5), exclus d'O8. */
import type { Communes } from "../articles-ville/releve";

export async function communesDuSite(): Promise<Communes> {
  const { VILLES_CORE } = await import("../adaptateur/axion-content-villes-core");
  return new Map(VILLES_CORE.map((v) => [v.slug, { nom: v.nameFr, region: v.region }]));
}
