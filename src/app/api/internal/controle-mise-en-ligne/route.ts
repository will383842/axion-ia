/**
 * Journal des contrôles après mise en ligne (P-obs-2) : le script `scripts/deploy/controle-gabarits.mjs`
 * du job `warm` y dépose son relevé (des comptes par famille de pages, ni adresse visitée ni secret).
 *
 * Gardé dans la table `settings` existante (aucune migration) : les 30 derniers, le plus récent en tête.
 * Même authentification que `deploy-notify`. L'interrupteur est côté émetteur
 * (`CONTROLE_MISE_EN_LIGNE_ENABLED`, variable GitHub, éteinte) : éteint, rien n'arrive ici.
 */
import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import type { Prisma } from "../../../../../prisma/generated/client";
import { checkRateLimit } from "@/lib/rate-limit";
import { ipDepuisEntetes } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CLE = "seo_controles_mise_en_ligne";
const GARDES = 30;

const texte = z.string().max(300);
const compte = z.number().int().min(0).max(1_000_000);
const sha = z.string().regex(/^[0-9a-zA-Z]{1,40}$/);
// Octets : plus grand qu'un compte de pages.
const octets = z.number().int().min(0).max(100_000_000).nullable();
const Corps = z.object({
  sha,
  shaPrecedent: sha.nullable(),
  gabarits: z.record(
    z.string().max(120),
    z.object({ total: compte, non200: compte, noindex: compte }),
  ),
  ecarts: z
    .array(
      z.object({
        gabarit: z.string().max(120),
        mesure: z.enum(["non200", "noindex"]),
        avant: compte,
        apres: compte,
        total: compte,
        nouveau: z.boolean().optional(),
      }),
    )
    .max(200),
  favicon: z.object({
    urls: z.array(texte).max(10),
    ecarts: z.array(texte).max(30),
    changee: z.boolean(),
  }),
  // R3, facultatifs : un relevé sans poids reste accepté.
  poids: z
    .record(
      z.string().max(120),
      z.object({
        mesurees: compte,
        nonMesurees: compte,
        htmlMax: octets,
        teteMax: octets,
        sansCompression: compte,
        sansVary: compte,
        mauvaisType: compte,
      }),
    )
    .optional(),
  constats: z
    .array(
      z.object({
        gabarit: z.string().max(120),
        mesure: z.enum(["html", "head", "compression", "vary", "content-type", "non_mesure"]),
        niveau: z.enum(["info", "alerte", "depasse"]),
        valeur: z.number().int().min(0).max(100_000_000),
        plafond: z.number().int().min(0).max(100_000_000),
      }),
    )
    .max(600)
    .optional(),
});

const empreinte = (v: string) => crypto.createHash("sha256").update(v, "utf8").digest();

export async function POST(req: NextRequest): Promise<Response> {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return new Response("revalidate_secret_missing", { status: 503 });

  const ip = ipDepuisEntetes(req.headers);
  const rl = await checkRateLimit(`internal:controle-mise-en-ligne:${ip}`, {
    limit: 10,
    windowSec: 60,
  });
  if (!rl.allowed) return new Response("rate_limited", { status: 429 });

  const recu = req.headers.get("X-Revalidate-Secret");
  if (!recu || !crypto.timingSafeEqual(empreinte(recu), empreinte(secret))) {
    return new Response("unauthorized", { status: 401 });
  }

  let brut: unknown;
  try {
    brut = await req.json();
  } catch {
    return new Response("invalid_json", { status: 400 });
  }
  const lu = Corps.safeParse(brut);
  if (!lu.success) return new Response("invalid_payload", { status: 400 });

  try {
    const ligne = await prisma.setting.findUnique({ where: { key: CLE } });
    const avant = (ligne?.value as { entrees?: unknown } | null)?.entrees;
    const anciennes = (Array.isArray(avant) ? avant : []) as { sha?: string }[];
    const entrees = [
      { le: new Date().toISOString(), ...lu.data },
      ...anciennes.filter((e) => e?.sha !== lu.data.sha),
    ].slice(0, GARDES);
    const value = { entrees } as unknown as Prisma.InputJsonValue;
    await prisma.setting.upsert({
      where: { key: CLE },
      create: { key: CLE, value, description: "Contrôles après mise en ligne (P-obs-2)" },
      update: { value },
    });
  } catch {
    return new Response("journal_indisponible", { status: 503 });
  }
  return Response.json({ ok: true });
}
