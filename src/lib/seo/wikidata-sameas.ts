/**
 * Knowledge Graph Wikidata sameAs triangulation (Sprint v7 Phase 10).
 *
 * Renforce le signal d'autorité Person/Organization en ajoutant des liens
 * `sameAs` vers Wikidata + sources externes croisées. Permet à Google
 * Knowledge Panel + AI Overviews + Perplexity de relier l'entité Axion-IA.com
 * (et la persona Manon) à une identité unique cross-platform.
 *
 * Pattern : on lit les Q-numbers Wikidata depuis env vars Coolify :
 *   - WIKIDATA_QNUMBER_AXIONIA  = QXXXXXXX (org)
 *   - WIKIDATA_QNUMBER_MANON    = QYYYYYYY (persona)
 *
 * Org Axion-IA : le Q-number par défaut vient du SSOT (`identite-legale-ssot.ts`),
 * la variable d'environnement le surcharge. Manon : env var seule, sinon vide. Aucune erreur build/runtime.
 *
 * Usage côté JSON-LD :
 *   const sameAs = buildOrganizationSameAs();
 *   const orgSchema = { ..., ...(sameAs.length > 0 ? { sameAs } : {}) };
 */

import { WIKIDATA_QNUMBER_AXIONIA_DEFAUT } from "@/lib/identite-legale-ssot";

const WIKIDATA_BASE_URL = "https://www.wikidata.org/wiki";

/**
 * Construit le tableau `sameAs` pour le schema Organization Axion-IA.com.
 * Inclut Wikidata si Q-number configuré + sources externes statiques
 * (LinkedIn, GitHub, etc.) qui peuvent être ajoutées en dur ici.
 */
export function buildOrganizationSameAs(): ReadonlyArray<string> {
  const sameAs: string[] = [];
  // La variable d'environnement surcharge la constante du SSOT ; si elle est
  // absente ou invalide (build GitHub Actions), on retombe sur la constante.
  const fromEnv = process.env.WIKIDATA_QNUMBER_AXIONIA;
  const qNumber = fromEnv && /^Q\d+$/.test(fromEnv) ? fromEnv : WIKIDATA_QNUMBER_AXIONIA_DEFAUT;
  sameAs.push(`${WIKIDATA_BASE_URL}/${qNumber}`);
  // Sources externes statiques — ajouter ici quand les profils existent
  // (LinkedIn entreprise, GitHub org, etc.). Pour l'instant : Wikidata only.
  return sameAs;
}

/**
 * Construit le tableau `sameAs` pour le schema Person Manon.
 * Note : Manon est une persona IA-générée (AI Act art. 50 disclosed).
 * L'identifiant Wikidata éventuel doit explicitement mentionner ce statut
 * dans la description Wikidata (pas une vraie personne physique).
 */
export function buildPersonManonSameAs(): ReadonlyArray<string> {
  const sameAs: string[] = [];
  const qNumber = process.env.WIKIDATA_QNUMBER_MANON;
  if (qNumber && /^Q\d+$/.test(qNumber)) {
    sameAs.push(`${WIKIDATA_BASE_URL}/${qNumber}`);
  }
  return sameAs;
}

/**
 * Helper combiné : retourne objet `{ sameAs: [...] }` ou `{}` si vide.
 * Évite d'ajouter une key vide dans le JSON-LD (signal sale).
 */
export function withSameAs(source: "axionia" | "manon"): { sameAs?: ReadonlyArray<string> } {
  const sameAs = source === "axionia" ? buildOrganizationSameAs() : buildPersonManonSameAs();
  return sameAs.length > 0 ? { sameAs } : {};
}

/**
 * Status helper pour admin UI : indique si Wikidata est configuré.
 * Utilisable côté admin `/content-gen/settings` pour visualiser l'état.
 */
export function getWikidataConfigStatus(): {
  readonly axioniaConfigured: boolean;
  readonly manonConfigured: boolean;
  readonly axioniaQNumber: string | null;
  readonly manonQNumber: string | null;
} {
  const axioniaQ = process.env.WIKIDATA_QNUMBER_AXIONIA ?? WIKIDATA_QNUMBER_AXIONIA_DEFAUT;
  const manonQ = process.env.WIKIDATA_QNUMBER_MANON ?? null;
  return {
    axioniaConfigured: !!axioniaQ && /^Q\d+$/.test(axioniaQ),
    manonConfigured: !!manonQ && /^Q\d+$/.test(manonQ),
    axioniaQNumber: axioniaQ,
    manonQNumber: manonQ,
  };
}
