/**
 * P-ia-10 · Lecture des pages CITÉES, pour l'étalonnage (`etalonnage.ts`). Aucune migration, aucune
 * écriture : relit le panel d'IA (`GeoPanelReponse`, 90 jours) et les exports « IA générative »
 * déjà déposés (`ContentGenConfig`, pages à citations > 0). Seuls des chemins publics sortent d'ici,
 * jamais le texte d'une question ni d'une requête.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { estDomaineAxion } from "../../content-gen/seo/panel-geo/panel";
import { CLES_IA } from "../ia-generative/stockage";
import { cheminDeCitation, type BlocEtalonnage } from "./etalonnage";

export const FENETRE_PANEL_JOURS = 90;
export const CLE_CONFIG_ETALONNAGE_PRECEDENT = "etalonnage";

function cheminAxion(brut: unknown): string | null {
  if (typeof brut !== "string") return null;
  try {
    const u = new URL(brut);
    if (!estDomaineAxion(u.hostname)) return null;
  } catch {
    return null; // un chemin nu n'est pas une URL citée par un moteur
  }
  return cheminDeCitation(brut);
}

export async function lireCheminsCites(
  prisma: Pick<PrismaClient, "geoPanelReponse" | "contentGenConfig">,
  maintenant: Date,
): Promise<Set<string>> {
  const out = new Set<string>();
  const depuis = new Date(maintenant.getTime() - FENETRE_PANEL_JOURS * 86_400_000);
  const reponses = await prisma.geoPanelReponse.findMany({
    where: { date: { gte: depuis } },
    select: { urlsCitees: true },
  });
  for (const r of reponses) {
    if (!Array.isArray(r.urlsCitees)) continue;
    for (const u of r.urlsCitees) {
      const c = cheminAxion(u);
      if (c) out.add(c);
    }
  }
  for (const cle of Object.values(CLES_IA)) {
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: cle } });
    const v = ligne?.value;
    if (typeof v !== "object" || v === null || Array.isArray(v)) continue;
    const pages = (v as Record<string, unknown>)["pages"];
    if (!Array.isArray(pages)) continue;
    for (const p of pages as unknown[]) {
      if (typeof p !== "object" || p === null) continue;
      const q = p as Record<string, unknown>;
      if (typeof q["citations"] !== "number" || !(q["citations"] > 0)) continue;
      if (typeof q["page"] !== "string") continue;
      const c = q["page"].startsWith("/") ? cheminDeCitation(q["page"]) : cheminAxion(q["page"]);
      if (c) out.add(c);
    }
  }
  return out;
}

/** Bloc d'étalonnage déjà stocké, ou `null` s'il manque ou est illisible. */
export function blocPrecedent(valeur: unknown): BlocEtalonnage | null {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return null;
  const b = (valeur as Record<string, unknown>)[CLE_CONFIG_ETALONNAGE_PRECEDENT];
  if (typeof b !== "object" || b === null) return null;
  const o = b as Record<string, unknown>;
  if (typeof o["mois"] !== "string" || !Array.isArray(o["criteres"])) return null;
  if (typeof o["historique"] !== "object" || o["historique"] === null) return null;
  return b as BlocEtalonnage;
}
