/**
 * Verrou de semaine (C.6) : clé unique `seo_equipe_passage:<semaine>` dans `content_gen_config`.
 * Pas de migration. L'exclusion repose sur l'unicité de `key` : `create` échoue (P2002) pour le
 * second. La reprise d'une semaine `echoue` est un compare-and-swap sur `updatedAt`.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

export const MODES_EQUIPE = ["routine", "secours"] as const;
export const ETATS_VERROU = ["pris", "fini", "echoue"] as const;
export type ModeEquipe = (typeof MODES_EQUIPE)[number];
export type EtatVerrou = (typeof ETATS_VERROU)[number];

export const RE_SEMAINE = /^\d{4}-S(0[1-9]|[1-4]\d|5[0-3])$/;
export const cleVerrou = (semaine: string) => `seo_equipe_passage:${semaine}`;

type Config = Pick<PrismaClient["contentGenConfig"], "create" | "findUnique" | "updateMany">;

export type ResultatVerrou = { ok: true; etat: EtatVerrou } | { ok: false; message: string };

interface ValeurVerrou {
  mode: ModeEquipe;
  etat: EtatVerrou;
  depuis: string;
}

function lire(v: unknown): ValeurVerrou | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  if (!(MODES_EQUIPE as readonly unknown[]).includes(o["mode"])) return null;
  if (!(ETATS_VERROU as readonly unknown[]).includes(o["etat"])) return null;
  return {
    mode: o["mode"] as ModeEquipe,
    etat: o["etat"] as EtatVerrou,
    depuis: String(o["depuis"] ?? ""),
  };
}

/** « 2026-12-07 à 10:47 » (UTC). */
function quand(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "date inconnue";
  const s = d.toISOString();
  return `${s.slice(0, 10)} à ${s.slice(11, 16)} UTC`;
}

const refus = (semaine: string, v: ValeurVerrou): ResultatVerrou => ({
  ok: false,
  message:
    v.etat === "fini"
      ? `Semaine ${semaine} déjà traitée par ${v.mode}, le ${quand(v.depuis)}.`
      : `Semaine ${semaine} déjà prise par ${v.mode}, le ${quand(v.depuis)}.`,
});

export async function poserVerrou(
  config: Config,
  e: { semaine: string; mode: ModeEquipe; etat: EtatVerrou },
  maintenant: Date = new Date(),
): Promise<ResultatVerrou> {
  const key = cleVerrou(e.semaine);
  const valeur: ValeurVerrou = { mode: e.mode, etat: e.etat, depuis: maintenant.toISOString() };

  if (e.etat === "pris") {
    try {
      await config.create({
        data: { key, value: valeur as never, description: "Verrou de passage de l'équipe SEO" },
      });
      return { ok: true, etat: "pris" };
    } catch (err) {
      if ((err as { code?: string }).code !== "P2002") throw err;
    }
    const ligne = await config.findUnique({ where: { key } });
    const actuel = lire(ligne?.value);
    if (!ligne || !actuel)
      return { ok: false, message: `Verrou de la semaine ${e.semaine} illisible.` };
    if (actuel.etat !== "echoue") return refus(e.semaine, actuel);
    // Reprise d'un passage échoué : une seule reprise gagne (compare-and-swap).
    const r = await config.updateMany({
      where: { key, updatedAt: ligne.updatedAt },
      data: { value: valeur as never },
    });
    if (r.count === 1) return { ok: true, etat: "pris" };
    const apres = lire((await config.findUnique({ where: { key } }))?.value);
    return apres ? refus(e.semaine, apres) : { ok: false, message: "Verrou en conflit." };
  }

  // fini / echoue : seul le détenteur du verrou `pris` peut conclure.
  const ligne = await config.findUnique({ where: { key } });
  const actuel = lire(ligne?.value);
  if (!ligne || !actuel)
    return { ok: false, message: `Aucun verrou pour la semaine ${e.semaine}.` };
  if (actuel.etat !== "pris" || actuel.mode !== e.mode) return refus(e.semaine, actuel);
  const r = await config.updateMany({
    where: { key, updatedAt: ligne.updatedAt },
    data: { value: { ...valeur, depuis: actuel.depuis } as never },
  });
  return r.count === 1 ? { ok: true, etat: e.etat } : { ok: false, message: "Verrou en conflit." };
}
