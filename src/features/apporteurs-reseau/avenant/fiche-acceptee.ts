/**
 * La fiche des commissions (annexe 1 bis) jointe à l'avenant n° 4. Figée AU CLIC : la preuve porte la clé et
 * l'empreinte de la version acceptée. Une fiche déposée ou retirée ensuite n'y change rien.
 */
import { enteteObjetR2 } from "@/lib/r2-storage";

import { lireCleVersionnee, versionCourante } from "../annexes-versions";

export interface FicheAcceptee {
  cle: string;
  sha256: string;
}

/**
 * La fiche EN SERVICE, si elle est enregistrée comme version (clé immuable) et présente au stockage. Sinon `null` :
 * l'avenant n° 4 ne se lit ni ne s'accepte (la clé fixe, elle, peut être réécrite : jamais une preuve). Ne lève jamais.
 */
export async function ficheEnService(): Promise<FicheAcceptee | null> {
  const v = await versionCourante("fiche-commissions");
  if (!v) return null;
  try {
    const e = await enteteObjetR2(v.cleR2);
    return e && e.taille > 0 ? { cle: v.cleR2, sha256: v.sha256 } : null;
  } catch {
    return null;
  }
}

/** La clé de la fiche figée dans la preuve, ou `null` (preuve sans fiche ou clé d'un autre document). */
export function cleFicheDeLaPreuve(preuve: unknown): string | null {
  if (typeof preuve !== "object" || preuve === null) return null;
  const f = (preuve as { ficheCommissions?: { cle?: unknown } | null }).ficheCommissions;
  const cle = f?.cle;
  return typeof cle === "string" && lireCleVersionnee(cle)?.documentId === "fiche-commissions"
    ? cle
    : null;
}
