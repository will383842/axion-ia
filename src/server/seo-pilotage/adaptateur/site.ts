/**
 * P-gsc-12 : ce qu'un site apporte au moteur Search Console. L'implémentation Axion-IA.com ENVELOPPE
 * l'existant sans le modifier ; aucun appelant actuel n'est rebranché.
 */
import { estUrlEligibleIndexingApiGoogle } from "@/server/content-gen/indexing/enqueue";
import { normaliserAdresse } from "../inventaire/adresse";
import { classerAdresse, type Classement, type ContexteFamilles } from "../inventaire/familles";
import { chargerNomsConnus } from "../ingestion/noms-connus";
import { MARQUES } from "../opportunites/intention";

export interface AdaptateurSite {
  /** Propriétés Search Console du site (vide = non configuré). */
  proprietes(env?: Readonly<Record<string, string | undefined>>): readonly string[];
  /** `null` : adresse illisible ou hors du site. */
  familles(url: string, ctx: ContexteFamilles): Classement | null;
  urlsIndexingApi(url: string): boolean;
  nomsPersonnels(prisma: Parameters<typeof chargerNomsConnus>[0]): Promise<string[]>;
  readonly marque: readonly string[];
}

export const adaptateurAxionIa: AdaptateurSite = {
  proprietes: (env = process.env) => (env["GSC_PROPERTY_URL"] ? [env["GSC_PROPERTY_URL"]] : []),
  familles: (url, ctx) => {
    const adresse = normaliserAdresse(url);
    return adresse ? classerAdresse(adresse, ctx) : null;
  },
  urlsIndexingApi: estUrlEligibleIndexingApiGoogle,
  nomsPersonnels: chargerNomsConnus,
  marque: MARQUES,
};
