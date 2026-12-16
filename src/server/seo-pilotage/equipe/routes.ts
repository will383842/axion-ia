/**
 * Logique des trois routes `/api/admin/seo-equipe/*` (lot 12), avec dépendances injectées.
 * Authentification : jeton porteur ; variable absente ou jeton faux = 404 (jamais 401 : la
 * route ne révèle pas son existence).
 */
import { NextResponse } from "next/server";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { construireDossier, type RedisLecture } from "./dossier";
import { resumerDossier } from "./dossier-resume";
import { jetonAttendu, jetonValide } from "./jeton";
import { enregistrerRapport, estModeEquipe } from "./rapport";
import { ETATS_VERROU, poserVerrou, RE_SEMAINE, type EtatVerrou } from "./verrou";

export interface DepsRoute {
  prisma: PrismaClient;
  redis?: RedisLecture | undefined;
  jeton?: string | undefined;
}

const SANS_CACHE = { "Cache-Control": "no-store" };
const introuvable = () => new NextResponse(null, { status: 404, headers: SANS_CACHE });
const json = (corps: unknown, status = 200) =>
  NextResponse.json(corps, { status, headers: SANS_CACHE });
const autorise = (req: Request, d: DepsRoute) =>
  jetonValide(req.headers.get("authorization"), "jeton" in d ? d.jeton : jetonAttendu());

async function corps(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const v: unknown = await req.json();
    return typeof v === "object" && v !== null && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export async function traiterDossier(req: Request, d: DepsRoute): Promise<NextResponse> {
  if (!autorise(req, d)) return introuvable();
  const semaine = new URL(req.url).searchParams.get("semaine") ?? "";
  if (!RE_SEMAINE.test(semaine)) return json({ erreur: "semaine invalide (AAAA-Sss)" }, 400);
  // `format=resume` (L12) : version courte pour le chef ; sans paramètre, le dossier complet.
  const format = new URL(req.url).searchParams.get("format");
  if (format !== null && format !== "resume" && format !== "complet")
    return json({ erreur: "format invalide (resume | complet)" }, 400);
  const dossier = await construireDossier(d.prisma, semaine, undefined, d.redis);
  return json(format === "resume" ? resumerDossier(dossier) : dossier);
}

export async function traiterVerrou(req: Request, d: DepsRoute): Promise<NextResponse> {
  if (!autorise(req, d)) return introuvable();
  const b = await corps(req);
  const semaine = typeof b?.["semaine"] === "string" ? b["semaine"] : "";
  const mode = b?.["mode"];
  const etat = b?.["etat"];
  if (
    !RE_SEMAINE.test(semaine) ||
    !estModeEquipe(mode) ||
    !(ETATS_VERROU as readonly unknown[]).includes(etat)
  )
    return json({ erreur: "corps invalide : {semaine, mode, etat}" }, 400);
  const r = await poserVerrou(d.prisma.contentGenConfig, {
    semaine,
    mode,
    etat: etat as EtatVerrou,
  });
  return r.ok ? json({ ok: true, etat: r.etat }) : json({ ok: false, message: r.message }, 409);
}

export async function traiterRapport(req: Request, d: DepsRoute): Promise<NextResponse> {
  if (!autorise(req, d)) return introuvable();
  const b = await corps(req);
  const semaine = typeof b?.["semaine"] === "string" ? b["semaine"] : "";
  const mode = b?.["mode"];
  if (!b || !estModeEquipe(mode))
    return json({ erreur: "corps invalide : {semaine, mode, rapport}" }, 400);
  const r = await enregistrerRapport(d.prisma.contentGenConfig, {
    semaine,
    mode,
    rapport: b["rapport"],
  });
  return r.ok ? json({ ok: true }) : json({ ok: false, message: r.message }, 400);
}
