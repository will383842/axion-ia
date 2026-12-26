import { versionContratSignee } from "./regles";

export type PreuveContrat = "complete" | "signature_absente" | "version_absente" | "contrat_absent";

/** La preuve du contrat d'un dossier signé ou résilié. Pur : ne suppose jamais une version. */
export function preuveContrat(a: {
  signatureApporteur: unknown;
  contratSigneCle: string | null;
}): PreuveContrat {
  const s = a.signatureApporteur;
  if (!s || typeof s !== "object" || Array.isArray(s)) return "signature_absente";
  if (versionContratSignee(s) === null) return "version_absente";
  return a.contratSigneCle ? "complete" : "contrat_absent";
}
