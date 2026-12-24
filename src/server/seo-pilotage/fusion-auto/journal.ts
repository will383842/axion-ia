/**
 * Fusion automatique (P-autonomie-7), côté site : réservation, conclusion et trace de chaque décision.
 * État dans `content_gen_config` (aucune migration). Une seule réservation à la fois, par
 * compare-and-swap sur `updatedAt` ; un état illisible refuse (échec FERMÉ).
 *
 * Le site ne fusionne rien et n'a aucun jeton GitHub. Il dit seulement si la recette est prouvée, si
 * l'équipe est arrêtée (disjoncteur) et si une autre fusion est en cours.
 */
import { NextResponse } from "next/server";
import { z } from "zod";

import type { PrismaClient } from "../../../../prisma/generated/client";
import { lireVerdictsParRecette } from "../actions/verdict-recette";
import { classerCauseGoogle } from "../diagnostic/moteur";
import { RECETTES } from "../diagnostic/recettes";
import { lireDisjoncteur, type DepsDisjoncteur } from "../equipe/disjoncteur";
import { jetonAttendu, jetonValide } from "../equipe/jeton";
import { lireEcartPlan } from "../inventaire/ecart-plan";
import {
  FUSIONS_MAX_24H,
  MOTIFS,
  PAGES_MAX,
  RE_CHEMIN,
  RE_SHA,
  estRecetteFusion,
  recetteEprouvee,
  type Motif,
  type RecetteFusion,
} from "./regles";

export const CLE_FUSION_AUTO = "seo_fusion_auto";
/** Au-delà, une réservation sans conclusion peut être conclue par un autre passage. */
export const BAIL_MS = 30 * 60_000;
const JOUR_MS = 24 * 3_600_000;
const GARDEES = 200;

const pr = z.number().int().positive().max(2_147_483_647);
const sha = z.string().regex(RE_SHA);
const runId = z.string().regex(/^[0-9]{1,20}$/);
const FusionSchema = z.object({
  pr,
  sha,
  recette: z.string().refine(estRecetteFusion),
  pages: z.number().int().positive(),
  runId,
  etat: z.enum(["en_cours", "fusionnee", "echouee"]),
  le: z.string().datetime(),
});
const RefusSchema = z.object({ pr, sha, motif: z.enum(MOTIFS), le: z.string().datetime() });
const EtatSchema = z.object({ fusions: z.array(FusionSchema), refus: z.array(RefusSchema) });
type Etat = z.infer<typeof EtatSchema>;

const CorpsSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("reserver"),
      pr,
      sha,
      recette: z.string(),
      chemins: z.array(z.string().max(300).regex(RE_CHEMIN)).min(1).max(PAGES_MAX.A),
      run_id: runId,
    })
    .strict(),
  z
    .object({
      action: z.literal("conclure"),
      pr,
      sha,
      etat: z.enum(["fusionnee", "echouee"]),
      run_id: runId,
    })
    .strict(),
  z.object({ action: z.literal("refus"), pr, sha, motif: z.enum(MOTIFS) }).strict(),
]);

export interface DepsFusion extends Omit<DepsDisjoncteur, "prisma"> {
  readonly prisma: PrismaClient;
  readonly jeton?: string | undefined;
}

const json = (corps: unknown, status = 200) =>
  NextResponse.json(corps, { status, headers: { "Cache-Control": "no-store" } });

async function lire(prisma: PrismaClient): Promise<{ etat: Etat; majLe: Date | null } | null> {
  const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_FUSION_AUTO } });
  if (!ligne) return { etat: { fusions: [], refus: [] }, majLe: null };
  const lu = EtatSchema.safeParse(ligne.value);
  return lu.success ? { etat: lu.data, majLe: ligne.updatedAt } : null;
}

/** `false` : quelqu'un a écrit entre-temps, rien n'est enregistré. */
async function ecrire(prisma: PrismaClient, etat: Etat, majLe: Date | null): Promise<boolean> {
  const value = { fusions: etat.fusions.slice(-GARDEES), refus: etat.refus.slice(-GARDEES) };
  if (majLe !== null) {
    const r = await prisma.contentGenConfig.updateMany({
      where: { key: CLE_FUSION_AUTO, updatedAt: majLe },
      data: { value },
    });
    return r.count === 1;
  }
  try {
    await prisma.contentGenConfig.create({
      data: { key: CLE_FUSION_AUTO, value, description: "P-autonomie-7 : fusions automatiques" },
    });
    return true;
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return false;
    throw err;
  }
}

/** Les pages ont-elles VRAIMENT le défaut que la recette corrige ? Relevés du site, jamais la PR. */
async function pagesConcernees(
  prisma: PrismaClient,
  recette: RecetteFusion,
  chemins: ReadonlyArray<string>,
): Promise<boolean> {
  if (recette === "absente_du_plan") {
    const ecart = await lireEcartPlan(prisma);
    return ecart !== null && chemins.every((c) => ecart.horsPlan.chemins.includes(c));
  }
  for (const chemin of chemins) {
    const inspection = await prisma.gscInspection.findFirst({
      where: { chemin },
      orderBy: { inspecteLe: "desc" },
    });
    if (!inspection || classerCauseGoogle(inspection) !== recette) return false;
  }
  return true;
}

/** Classe B : des pages témoins figées AVANT la fusion, rangées sur la ligne de cette PR. */
async function temoinGele(prisma: PrismaClient, numero: number, recette: string): Promise<boolean> {
  const lignes = await prisma.seoModification.findMany({
    where: { prNumero: numero, recette },
    select: { temoinGele: true },
    take: 20,
  });
  return lignes.some((l) => {
    const chemins = (l.temoinGele as { chemins?: unknown } | null)?.chemins;
    return Array.isArray(chemins) && chemins.length > 0;
  });
}

async function refusDeFond(
  d: DepsFusion,
  b: { pr: number; recette: RecetteFusion; chemins: ReadonlyArray<string> },
  maintenant: Date,
): Promise<Motif | null> {
  if ((await lireDisjoncteur({ ...d, maintenant })).declenche) return "disjoncteur";
  const classe = RECETTES[b.recette].classe;
  if (classe === "B" && b.chemins.length > PAGES_MAX.B) return "taille";
  const verdicts = await lireVerdictsParRecette(d.prisma, maintenant);
  if (!recetteEprouvee(verdicts, b.recette, b.chemins)) return "recette_non_eprouvee";
  if (!(await pagesConcernees(d.prisma, b.recette, b.chemins))) return "page_non_concernee";
  if (classe === "B" && !(await temoinGele(d.prisma, b.pr, b.recette))) return "temoin_absent";
  return null;
}

function refusDeRang(etat: Etat, b: { pr: number; sha: string }, maintenant: Date): Motif | null {
  if (etat.fusions.some((f) => f.etat === "en_cours")) return "fusion_en_cours";
  if (etat.fusions.some((f) => f.pr === b.pr && f.sha === b.sha)) return "deja_tentee";
  const recentes = etat.fusions.filter(
    (f) => f.etat === "fusionnee" && maintenant.getTime() - Date.parse(f.le) < JOUR_MS,
  );
  return recentes.length >= FUSIONS_MAX_24H ? "plafond_24h" : null;
}

/** GET : la réservation en cours. POST : `reserver`, `conclure` ou `refus` (trace seule). */
export async function traiterFusion(req: Request, d: DepsFusion): Promise<NextResponse> {
  if (!jetonValide(req.headers.get("authorization"), "jeton" in d ? d.jeton : jetonAttendu()))
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const maintenant = d.maintenant ?? new Date();
  const refuser = (motif: Motif) => json({ ok: false, motif }, 409);
  try {
    if (req.method === "GET") {
      const lu = await lire(d.prisma);
      if (!lu) return refuser("journal_illisible");
      const f = lu.etat.fusions.find((x) => x.etat === "en_cours");
      const perimee = f ? maintenant.getTime() - Date.parse(f.le) >= BAIL_MS : false;
      return json({ ok: true, en_cours: f ? { pr: f.pr, sha: f.sha, perimee } : null });
    }
    const p = CorpsSchema.safeParse(await req.json().catch(() => null));
    if (!p.success) return json({ erreur: "corps invalide" }, 400);
    const b = p.data;
    let motifFond: Motif | null = null;
    if (b.action === "reserver") {
      if (!estRecetteFusion(b.recette)) return refuser("recette");
      motifFond = await refusDeFond(d, { ...b, recette: b.recette }, maintenant);
    }
    const lu = await lire(d.prisma);
    if (!lu) return refuser("journal_illisible");
    const { etat, majLe } = lu;
    const le = maintenant.toISOString();

    if (b.action === "conclure") {
      const f = etat.fusions.find((x) => x.etat === "en_cours" && x.pr === b.pr && x.sha === b.sha);
      const droit =
        f && (f.runId === b.run_id || maintenant.getTime() - Date.parse(f.le) >= BAIL_MS);
      if (!f || !droit) return refuser("fusion_en_cours");
      f.etat = b.etat;
      return (await ecrire(d.prisma, etat, majLe)) ? json({ ok: true }) : refuser("indisponible");
    }

    const motif = b.action === "refus" ? b.motif : (motifFond ?? refusDeRang(etat, b, maintenant));
    if (motif) {
      // Même refus au même commit : déjà tracé.
      const vu = etat.refus.findLast((r) => r.pr === b.pr);
      if (vu?.sha !== b.sha || vu.motif !== motif) {
        etat.refus.push({ pr: b.pr, sha: b.sha, motif, le });
        await ecrire(d.prisma, etat, majLe);
      }
      return b.action === "refus" ? json({ ok: true }) : refuser(motif);
    }
    if (b.action !== "reserver" || !estRecetteFusion(b.recette)) return refuser("recette");
    etat.fusions.push({
      pr: b.pr,
      sha: b.sha,
      recette: b.recette,
      pages: b.chemins.length,
      runId: b.run_id,
      etat: "en_cours",
      le,
    });
    return (await ecrire(d.prisma, etat, majLe)) ? json({ ok: true }) : refuser("fusion_en_cours");
  } catch {
    // Base absente ou en panne : jamais une fusion, jamais un détail dans un journal public.
    return json({ ok: false, motif: "indisponible" satisfies Motif }, 503);
  }
}
