/**
 * Jeton porteur de l'équipe SEO (lot 12). Comparaison à temps constant, sur des empreintes de
 * même longueur : la longueur du jeton attendu ne fuit pas.
 * Variable absente ou vide = refus (c'est l'interrupteur : les routes répondent 404).
 */
import { createHash, timingSafeEqual } from "node:crypto";

const empreinte = (t: string) => createHash("sha256").update(t, "utf8").digest();

export function jetonValide(
  entete: string | null | undefined,
  attendu: string | undefined,
): boolean {
  if (!attendu) return false;
  const m = /^Bearer (.+)$/.exec(entete ?? "");
  const recu = m?.[1] ?? "";
  // Les deux comparaisons sont toujours faites, pour ne pas varier selon la présence d'un jeton.
  const egal = timingSafeEqual(empreinte(recu), empreinte(attendu));
  return recu.length > 0 && egal;
}

/**
 * Lu à l'exécution. `SEO_EQUIPE_JETON` n'est volontairement pas dans le schéma de `src/env.ts`
 * (fichier hors périmètre du lot 12) : optionnel, sans effet sur SKIP_ENV_VALIDATION ni le build.
 */
export function jetonAttendu(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | undefined {
  const v = env["SEO_EQUIPE_JETON"];
  return v && v.length > 0 ? v : undefined;
}
