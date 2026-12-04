/**
 * Rapport chiffré PRIVÉ d'un passage (C.4) : stocké en base (`content_gen_config`), jamais dans le
 * dépôt. Borné ; refusé s'il contient une adresse e-mail ou un numéro de téléphone.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { RE_SEMAINE, type ModeEquipe, MODES_EQUIPE } from "./verrou";

export const TAILLE_MAX_RAPPORT = 200 * 1024;
export const cleRapport = (semaine: string, mode: ModeEquipe) =>
  `seo_equipe_rapport:${semaine}:${mode}`;

const RE_EMAIL = /[a-z0-9._%+-]+\s?@\s?[a-z0-9-]+/i;
const RE_TEL = /(?<![0-9])(?:(?:\+33|0033|0)[ .-]?[1-9](?:[ .-]?[0-9]){8})(?![0-9])/;

export function estModeEquipe(v: unknown): v is ModeEquipe {
  return (MODES_EQUIPE as readonly unknown[]).includes(v);
}

export async function enregistrerRapport(
  config: Pick<PrismaClient["contentGenConfig"], "upsert">,
  e: { semaine: string; mode: ModeEquipe; rapport: unknown },
  maintenant: Date = new Date(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!RE_SEMAINE.test(e.semaine)) return { ok: false, message: "semaine invalide" };
  if (typeof e.rapport !== "object" || e.rapport === null || Array.isArray(e.rapport))
    return { ok: false, message: "rapport : objet attendu" };
  const texte = JSON.stringify(e.rapport);
  if (Buffer.byteLength(texte) > TAILLE_MAX_RAPPORT)
    return { ok: false, message: "rapport trop volumineux" };
  if (RE_EMAIL.test(texte) || RE_TEL.test(texte))
    return { ok: false, message: "rapport refusé : donnée personnelle détectée" };
  const value = {
    semaine: e.semaine,
    mode: e.mode,
    recuLe: maintenant.toISOString(),
    rapport: e.rapport,
  };
  const key = cleRapport(e.semaine, e.mode);
  await config.upsert({
    where: { key },
    create: { key, value: value as never, description: "Rapport privé de l'équipe SEO" },
    update: { value: value as never },
  });
  return { ok: true };
}
