/**
 * Les fichiers du catalogue sont-ils déposés, et que pèsent-ils ? Une simple lecture d'en-tête : le PDF
 * n'est pas téléchargé. Absent, vide ou stockage en panne : `null`, jamais d'exception.
 */
import { enteteObjetR2, isR2Configured } from "@/lib/r2-storage";

import { CLE_R2_CATALOGUE_2027 } from "../../documents-prives";
import { CLE_R2_CATALOGUE_2027_IMPRIMEUR } from "./modele";

/** Le client de stockage n'a pas de délai à lui : la page ne l'attend pas plus longtemps. */
const DELAI_MS = 3_000;

async function taille(cle: string): Promise<number | null> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  try {
    const entete = await Promise.race([
      enteteObjetR2(cle),
      new Promise<never>((_r, refuser) => {
        minuteur = setTimeout(() => refuser(new Error("délai")), DELAI_MS);
      }),
    ]);
    return entete && entete.taille > 0 ? entete.taille : null;
  } catch {
    console.warn("[catalogue-2027] stockage privé illisible : carte cachée");
    return null;
  } finally {
    clearTimeout(minuteur);
  }
}

export interface PoidsCatalogue {
  /** Octets du fond A4 ; le PDF au nom de la personne pèse à peine plus. */
  readonly bureau: number;
  /** `null` : fichier de l'imprimeur pas encore déposé. */
  readonly imprimeur: number | null;
}

export async function poidsCatalogue(): Promise<PoidsCatalogue | null> {
  if (!isR2Configured()) return null;
  const [bureau, imprimeur] = await Promise.all([
    taille(CLE_R2_CATALOGUE_2027),
    taille(CLE_R2_CATALOGUE_2027_IMPRIMEUR),
  ]);
  return bureau === null ? null : { bureau, imprimeur };
}
