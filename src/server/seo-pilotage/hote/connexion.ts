/** Temps de poignée de main TLS et de HEAD `/fr` (lot 25). Mesures injectables. */
import { connect } from "node:tls";

export type EtatConnexion =
  | {
      readonly etat: "ok";
      readonly tlsMs: number;
      readonly headMs: number;
      readonly statut: number;
    }
  | { readonly etat: "ecart"; readonly motif: "statut_inattendu"; readonly statut: number }
  | { readonly etat: "indisponible" };

export interface DepsConnexion {
  readonly tls?: (hote: string) => Promise<number>;
  readonly head?: (url: string) => Promise<{ statut: number; ms: number }>;
}

const TIMEOUT_MS = 10_000;

export function mesurerTls(hote: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const s = connect({ host: hote, port: 443, servername: hote, timeout: TIMEOUT_MS }, () => {
      const ms = Date.now() - t0;
      s.end();
      resolve(ms);
    });
    s.on("timeout", () => {
      s.destroy();
      reject(new Error("timeout"));
    });
    s.on("error", reject);
  });
}

export async function headReel(url: string): Promise<{ statut: number; ms: number }> {
  const t0 = Date.now();
  const r = await fetch(url, {
    method: "HEAD",
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return { statut: r.status, ms: Date.now() - t0 };
}

/** `/fr` doit répondre 200 ; toute panne réseau rend « indisponible », un autre statut « écart ». */
export async function verifierConnexion(
  hote: string,
  deps: DepsConnexion = {},
): Promise<EtatConnexion> {
  try {
    const tlsMs = await (deps.tls ?? mesurerTls)(hote);
    const h = await (deps.head ?? headReel)(`https://${hote}/fr`);
    if (h.statut !== 200) return { etat: "ecart", motif: "statut_inattendu", statut: h.statut };
    return { etat: "ok", tlsMs, headMs: h.ms, statut: h.statut };
  } catch {
    return { etat: "indisponible" };
  }
}
