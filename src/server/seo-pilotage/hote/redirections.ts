/**
 * Redirections d'hôte (lot 25) : `http://apex`, `http://www` et `https://www` → `https://apex`, chacune en UN SEUL
 * 301. Seule exception, `http://www` peut passer par `https://www` : c'est la pratique attendue avec HSTS (chaque
 * hôte passe d'abord en https). Lecture sans suivre les redirections.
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

/** `http://www` : un 301 direct, ou un 301 vers `https://www` puis un 301 vers le domaine nu. Rien de plus. */
async function verifierHttpWww(apex: string, lire: LireRedirection): Promise<EtatRedirection> {
  const depart = `http://www.${apex}/fr`;
  const direct = await verifierRedirection(depart, `https://${apex}/fr`, lire);
  if (direct.etat !== "ecart" || direct.motif !== "destination") return direct;
  const versWww = await verifierRedirection(depart, `https://www.${apex}/fr`, lire);
  if (versWww.etat !== "ok") return versWww;
  return verifierRedirection(`https://www.${apex}/fr`, `https://${apex}/fr`, lire);
}

export interface ResultatRedirections {
  readonly httpVersHttps: EtatRedirection;
  readonly wwwVersApex: EtatRedirection;
  /** `http://www` → `https://apex`, en un saut ou par `https://www` (R6). Absent d'un instantané ancien. */
  readonly httpWwwVersApex?: EtatRedirection;
}

export async function verifierRedirections(
  apex: string,
  lire: LireRedirection = lireRedirectionReelle,
): Promise<ResultatRedirections> {
  const [httpVersHttps, wwwVersApex, httpWwwVersApex] = await Promise.all([
    verifierRedirection(`http://${apex}/fr`, `https://${apex}/fr`, lire),
    verifierRedirection(`https://www.${apex}/fr`, `https://${apex}/fr`, lire),
    verifierHttpWww(apex, lire),
  ]);
  return { httpVersHttps, wwwVersApex, httpWwwVersApex };
}
