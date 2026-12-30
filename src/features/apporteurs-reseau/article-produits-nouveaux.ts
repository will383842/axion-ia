/**
 * L'article du contrat qui règle les produits créés après la signature (audit d'argent n° 13) :
 * A1.8 à partir de la 2.8 (A1.7 y est le compte personnel de formation), A1.7 avant ; contrat
 * illisible : « annexe 1 », sans numéro.
 */
import { versionAuMoins } from "./regle-attribution";
import { GRILLE_DE_LA_VERSION } from "./regles";

export function articleProduitsNouveaux(signature: unknown, avenant?: unknown): string {
  if (versionAuMoins(signature, "2.8", avenant)) return "annexe 1, A1.8";
  const v = (signature as { version?: unknown } | null | undefined)?.version;
  return typeof v === "string" && GRILLE_DE_LA_VERSION[v] === "v2" ? "annexe 1, A1.7" : "annexe 1";
}
