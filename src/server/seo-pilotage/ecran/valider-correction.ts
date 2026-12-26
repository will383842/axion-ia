/**
 * P-gsc-11 : liste « cliquez Valider la correction » de l'onglet « Équipe SEO ». LECTURE SEULE.
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_VALIDER_CORRECTION_ENABLED="true"` exact, aucune lecture.
 *
 * Série : lecture unique des motifs (totaux quotidiens de la tâche `motifs-jour`). Une correction
 * (`SeoModification` appliquée) ne porte pas de motif : on prend celui de son adresse dans
 * `SeoUrlConnue` (le code quitté s'il a changé depuis la correction, sinon le code actuel).
 */
import { CIBLES_HORS_PAGE } from "../actions/registre";
import type { PrismaClient } from "../../../../prisma/generated/client";

import { lireMotifs, type SerieMotif as SerieLue } from "../lecture-unique/motifs";
import { LIBELLES_MOTIF, type CodeMotif } from "../motifs/codes";
import {
  motifsAValider,
  type CorrectionMotif,
  type MotifAValider,
  type SerieMotif,
} from "./motifs-a-valider";

const JOUR_MS = 86_400_000;
/** 14 jours d'effet + 35 jours (rythme mensuel) : au-delà, la correction n'est plus proposée. */
export const AGE_MAX_CORRECTION_JOURS = 49;

export type VueValiderCorrection =
  | { readonly etat: "indisponible" }
  | {
      readonly etat: "lu";
      readonly motifs: ReadonlyArray<MotifAValider & { readonly libelle: string }>;
    };

type PrismaValider = Pick<
  PrismaClient,
  "seoMotifJour" | "contentGenConfig" | "seoModification" | "seoUrlConnue"
>;

const jour = (d: Date): string => d.toISOString().slice(0, 10);

function chemin(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return url;
  }
}

/** Un jour relevé sans point pour un motif vaut zéro (la tâche n'écrit que les comptes non nuls). */
function series(releve: ReadonlyArray<SerieLue>): SerieMotif[] {
  const jours = [...new Set(releve.flatMap((s) => s.points.map((p) => p.date)))].sort();
  return releve
    .filter((s) => s.code !== "indexe")
    .map((s) => {
      const m = new Map(s.points.map((p) => [p.date, p.nombre]));
      return { motif: s.code, points: jours.map((j) => ({ jour: j, adresses: m.get(j) ?? 0 })) };
    });
}

/** Total inspecté par jour, TOUS les codes (« indexé » compris). */
function totalInspecte(releve: ReadonlyArray<SerieLue>): SerieMotif {
  const m = new Map<string, number>();
  for (const s of releve) for (const p of s.points) m.set(p.date, (m.get(p.date) ?? 0) + p.nombre);
  return { motif: "total", points: [...m].map(([jour, adresses]) => ({ jour, adresses })) };
}

export async function lireMotifsAValider(
  prisma: PrismaValider,
  o: {
    readonly maintenant: Date;
    readonly env?: Readonly<Record<string, string | undefined>>;
  },
): Promise<VueValiderCorrection | null> {
  if ((o.env ?? process.env)["SEO_VALIDER_CORRECTION_ENABLED"] !== "true") return null;
  try {
    const debut = new Date(o.maintenant.getTime() - AGE_MAX_CORRECTION_JOURS * JOUR_MS);
    const [motifs, modifications] = await Promise.all([
      lireMotifs({ prisma, maintenant: o.maintenant, jours: AGE_MAX_CORRECTION_JOURS + 7 }),
      prisma.seoModification.findMany({
        where: {
          etat: { in: ["appliquee", "mesuree"] },
          appliqueeLe: { gte: debut },
          url: { not: null },
          cibleType: { notIn: [...CIBLES_HORS_PAGE] },
        },
        select: { url: true, appliqueeLe: true },
      }),
    ]);
    // `null` = illisible ou aucun relevé : jamais une liste vide.
    if (motifs === null) return { etat: "indisponible" };
    const chemins = [...new Set(modifications.flatMap((m) => (m.url ? [chemin(m.url)] : [])))];
    const adresses = chemins.length
      ? await prisma.seoUrlConnue.findMany({
          where: { chemin: { in: chemins } },
          select: { chemin: true, dernierCode: true, codePrecedent: true, codeChangeLe: true },
        })
      : [];
    const parChemin = new Map(adresses.map((a) => [a.chemin, a]));
    const corrections = modifications.flatMap<CorrectionMotif>((m) => {
      const a = m.url ? parChemin.get(chemin(m.url)) : undefined;
      if (!a || !m.appliqueeLe) return [];
      const quitte =
        a.codeChangeLe && a.codeChangeLe >= m.appliqueeLe ? a.codePrecedent : a.dernierCode;
      if (!quitte || quitte === "indexe") return [];
      return [{ motif: quitte, appliqueeLe: jour(m.appliqueeLe) }];
    });
    return {
      etat: "lu",
      motifs: motifsAValider(
        series(motifs.inspection),
        corrections,
        totalInspecte(motifs.inspection),
      ).map((m) => ({
        ...m,
        libelle: LIBELLES_MOTIF[m.motif as CodeMotif] ?? m.motif,
      })),
    };
  } catch {
    return { etat: "indisponible" };
  }
}
