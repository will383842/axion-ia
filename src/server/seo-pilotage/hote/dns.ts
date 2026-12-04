/** DNS A/AAAA de l'hôte (lot 25). Résolveur injectable ; une panne rend `indisponible`, jamais un écart. */
import { resolve4, resolve6 } from "node:dns/promises";

export interface ResolveurDns {
  readonly a: (hote: string) => Promise<string[]>;
  readonly aaaa: (hote: string) => Promise<string[]>;
}

export const RESOLVEUR_REEL: ResolveurDns = { a: resolve4, aaaa: resolve6 };

export type EtatDns =
  | { readonly etat: "ok"; readonly a: number; readonly aaaa: number }
  | { readonly etat: "ecart"; readonly motif: "aucune_adresse" }
  | { readonly etat: "indisponible" };

const codeAbsence = (e: unknown): boolean => {
  const c = (e as { code?: unknown } | null)?.code;
  return c === "ENODATA" || c === "ENOTFOUND";
};

/** Compte les adresses ; aucune adresse A ni AAAA = écart ; panne du résolveur = indisponible. */
export async function verifierDns(
  hote: string,
  r: ResolveurDns = RESOLVEUR_REEL,
): Promise<EtatDns> {
  const lire = async (f: () => Promise<string[]>): Promise<number | null> => {
    try {
      return (await f()).length;
    } catch (e) {
      return codeAbsence(e) ? 0 : null;
    }
  };
  const [a, aaaa] = await Promise.all([lire(() => r.a(hote)), lire(() => r.aaaa(hote))]);
  if (a === null && aaaa === null) return { etat: "indisponible" };
  if ((a ?? 0) + (aaaa ?? 0) === 0) {
    // Un côté en panne et l'autre vide : on ne conclut pas à un écart.
    if (a === null || aaaa === null) return { etat: "indisponible" };
    return { etat: "ecart", motif: "aucune_adresse" };
  }
  return { etat: "ok", a: a ?? 0, aaaa: aaaa ?? 0 };
}
