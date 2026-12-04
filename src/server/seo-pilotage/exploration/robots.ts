/**
 * Robots suivis par les statistiques d'exploration maison (lot 16). Module PUR.
 *
 * Googlebot, Bingbot, puis les robots d'IA de la liste fermée de `geo/robots-ia.ts` (réutilisée
 * en lecture). Le user-agent brut est classé puis jeté : seul l'identifiant sort d'ici.
 * Un user-agent est DÉCLARATIF : sans la vérification par DNS inverse (`caddy.ts`), « Googlebot »
 * peut être un imitateur. Les chiffres Cloudflare sont donc « déclarés », ceux de Caddy « vérifiés ».
 */
import { classerUserAgent } from "../geo/robots-ia";

export type RobotMoteur = "googlebot" | "bingbot";

/** Jetons des moteurs, en minuscules. */
export const JETONS_MOTEURS: ReadonlyArray<{
  readonly jeton: string;
  readonly robot: RobotMoteur;
}> = [
  { jeton: "googlebot", robot: "googlebot" },
  { jeton: "bingbot", robot: "bingbot" },
];

export function classerRobotExploration(userAgent: string): string | null {
  if (typeof userAgent !== "string" || userAgent === "") return null;
  const ua = userAgent.toLowerCase();
  for (const m of JETONS_MOTEURS) if (ua.includes(m.jeton)) return m.robot;
  return classerUserAgent(userAgent)?.robot ?? null;
}

export interface LigneExploration {
  readonly date: string;
  readonly robot: string;
  readonly code: number;
  readonly nombre: number;
}

export function estRobotMoteur(r: string): r is RobotMoteur {
  return r === "googlebot" || r === "bingbot";
}
