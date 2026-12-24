/**
 * Grille de prix réelle (providers/anthropic.ts), importée À LA DEMANDE : ce module lourd (SDK,
 * Redis) n'est chargé que par la route qui solde, jamais par le décideur pur ni par les tests.
 */
import type { Grille } from "./decider";

export async function grilleAnthropic(): Promise<Grille> {
  const m = await import("../../adaptateur/axion-server-content-gen-providers-anthropic");
  return { connu: m.modeleAvecPrixConnu, calcul: m.computeCost };
}
