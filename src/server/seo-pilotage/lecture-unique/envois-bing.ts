/** Envois à l'API Bing par expéditeur, pour la console (administrateurs). Lecture seule, bornée ; `null` = illisible. */
import { lireEnvoisBing, type EnvoiBing } from "../adaptateur/axion-lib-seo-bing-envois-compteur";

export type { EnvoiBing };

export async function chargerEnvoisBing(
  delaiMs: number = 2_000,
): Promise<ReadonlyArray<EnvoiBing> | null> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  try {
    const { redis } = await import("../adaptateur/axion-lib-redis");
    return await Promise.race([
      lireEnvoisBing(redis),
      new Promise<null>((ok) => {
        minuterie = setTimeout(() => ok(null), delaiMs);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(minuterie);
  }
}
