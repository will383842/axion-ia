/**
 * Redirections d'hôte (lot 25) : `http://apex`, `http://www` et `https://www` → `https://apex`, chacune en UN SEUL
 * 301 (pas de chaîne). Lecture sans suivre les redirections.
 */

export type EtatRedirection =
  | { readonly etat: "ok" }
  | { readonly etat: "ecart"; readonly motif: "statut" | "destination" }
  | { readonly etat: "indisponible" };

export type LireRedirection = (url: string) => Promise<{ statut: number; location: string | null }>;

export const lireRedirectionReelle: LireRedirection = async (url) => {
  const r = await fetch(url, {
    method: "HEAD",
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  });
  return { statut: r.status, location: r.headers.get("location") };
};

export async function verifierRedirection(
  depart: string,
  attendu: string,
  lire: LireRedirection = lireRedirectionReelle,
): Promise<EtatRedirection> {
  try {
    const r = await lire(depart);
    if (r.statut !== 301) return { etat: "ecart", motif: "statut" };
    let cible: string | null = null;
    try {
      cible = r.location ? new URL(r.location, depart).toString() : null;
    } catch {
      cible = null;
    }
    return cible === attendu ? { etat: "ok" } : { etat: "ecart", motif: "destination" };
  } catch {
    return { etat: "indisponible" };
  }
}

export interface ResultatRedirections {
  readonly httpVersHttps: EtatRedirection;
  readonly wwwVersApex: EtatRedirection;
  /** `http://www` → `https://apex` en un saut (R6). Absent d'un instantané ancien. */
  readonly httpWwwVersApex?: EtatRedirection;
}

export async function verifierRedirections(
  apex: string,
  lire: LireRedirection = lireRedirectionReelle,
): Promise<ResultatRedirections> {
  const [httpVersHttps, wwwVersApex, httpWwwVersApex] = await Promise.all([
    verifierRedirection(`http://${apex}/fr`, `https://${apex}/fr`, lire),
    verifierRedirection(`https://www.${apex}/fr`, `https://${apex}/fr`, lire),
    verifierRedirection(`http://www.${apex}/fr`, `https://${apex}/fr`, lire),
  ]);
  return { httpVersHttps, wwwVersApex, httpWwwVersApex };
}
