/**
 * F158 — stockage des volumes : AUCUNE migration. Carte complète dans `content_gen_config`
 * (clé `seo_volumes_mots_cles_v1`), volume des mots-clés de campagne dans `keywords.search_volume`.
 *
 * Écrivain unique : la tâche `bing-releve` (job planifié). Un lancement manuel simultané = dernier
 * écrivain gagne, sans gravité (mesures idempotentes). La console et le plan 365 ne font que LIRE.
 * Ne touche JAMAIS `usage_count` ni `last_used_at` (le sélecteur réserve par `FOR UPDATE SKIP LOCKED`).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { PLAN_COMPLET } from "../adaptateur/axion-server-content-gen-plan-365-plan-complet";
import {
  CLE_CARTE_VOLUMES,
  normaliserRequete,
  type Candidat,
  type CarteVolumes,
  type MesureGsc,
} from "./volumes";

export const SEMAINES_GSC = 13;
const TOP_GSC = 5000;
const LOT_ECRITURE = 50;

export interface CandidatsLus {
  readonly candidats: Candidat[];
  /** cle normalisée → ids `keywords` portant ce terme. */
  readonly idsParCle: Map<string, string[]>;
  /** id `keywords` → volume déjà écrit (`null` = jamais). */
  readonly volumeActuel: Map<string, number | null>;
}

export async function lireCarte(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  strict = false,
): Promise<CarteVolumes> {
  try {
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_CARTE_VOLUMES } });
    const v = ligne?.value;
    if (typeof v !== "object" || v === null || Array.isArray(v)) return {};
    return v as unknown as CarteVolumes;
  } catch (err) {
    if (strict) throw err;
    return {};
  }
}

export async function ecrireCarte(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  carte: CarteVolumes,
): Promise<void> {
  const value = JSON.parse(JSON.stringify(carte)) as object;
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_CARTE_VOLUMES },
    create: {
      key: CLE_CARTE_VOLUMES,
      value,
      description: "Volumes de recherche indice par mot-clé (F158)",
    },
    update: { value },
  });
}

export async function lireCandidats(prisma: Pick<PrismaClient, "keyword">): Promise<CandidatsLus> {
  const candidats: Candidat[] = [];
  const idsParCle = new Map<string, string[]>();
  const volumeActuel = new Map<string, number | null>();
  const vus = new Set<string>();
  const lignes = await prisma.keyword.findMany({
    select: { id: true, term: true, searchVolume: true },
  });
  for (const l of lignes) {
    volumeActuel.set(l.id, l.searchVolume);
    const cle = normaliserRequete(l.term);
    if (!cle) continue;
    const ids = idsParCle.get(cle) ?? [];
    ids.push(l.id);
    idsParCle.set(cle, ids);
    if (vus.has(cle)) continue;
    vus.add(cle);
    candidats.push({ cle, terme: l.term, source: "campagne" });
  }
  for (const s of PLAN_COMPLET) {
    const cle = normaliserRequete(s.motCle);
    if (!cle || vus.has(cle)) continue;
    vus.add(cle);
    candidats.push({
      cle,
      terme: s.motCle,
      source: "plan365",
      jourCible: s.jourCible,
      ...(s.prioritaire === true ? { prioritaire: true } : {}),
    });
  }
  return { candidats, idsParCle, volumeActuel };
}

export async function lireGsc(
  prisma: Pick<PrismaClient, "gscPageRequeteSemaine" | "gscRequete">,
  maintenant: Date,
): Promise<Map<string, MesureGsc>> {
  const depuis = new Date(maintenant.getTime() - SEMAINES_GSC * 7 * 86_400_000);
  const groupes = await prisma.gscPageRequeteSemaine.groupBy({
    by: ["requeteId"],
    where: { typeRecherche: "web", semaine: { gte: depuis } },
    _sum: { impressions: true, positionSum: true },
    orderBy: { _sum: { impressions: "desc" } },
    take: TOP_GSC,
  });
  const out = new Map<string, MesureGsc>();
  if (groupes.length === 0) return out;
  const textes = await prisma.gscRequete.findMany({
    where: { id: { in: groupes.map((g) => g.requeteId) } },
    select: { id: true, texte: true },
  });
  const texteDe = new Map(textes.map((t) => [t.id, t.texte]));
  for (const g of groupes) {
    const texte = texteDe.get(g.requeteId);
    const cle = texte ? normaliserRequete(texte) : "";
    const imp = g._sum.impressions ?? 0;
    if (!cle || imp <= 0) continue;
    const posSum = g._sum.positionSum ?? 0;
    const avant = out.get(cle);
    const totalImp = (avant?.impressions ?? 0) + imp;
    const totalPos = (avant ? (avant.position ?? 0) * avant.impressions : 0) + posSum;
    out.set(cle, { impressions: totalImp, position: totalPos / totalImp });
  }
  return out;
}

/** `updateMany` par lots de 50 ids regroupés par valeur, chacun dans sa propre petite transaction. */
export async function ecrireSearchVolume(
  prisma: Pick<PrismaClient, "keyword" | "$transaction">,
  paires: ReadonlyArray<{ readonly id: string; readonly volume: number }>,
): Promise<number> {
  const parValeur = new Map<number, string[]>();
  for (const p of paires) {
    const l = parValeur.get(p.volume) ?? [];
    l.push(p.id);
    parValeur.set(p.volume, l);
  }
  let ecrites = 0;
  for (const [searchVolume, ids] of parValeur) {
    for (let i = 0; i < ids.length; i += LOT_ECRITURE) {
      const lot = ids.slice(i, i + LOT_ECRITURE);
      await prisma.$transaction([
        prisma.keyword.updateMany({ where: { id: { in: lot } }, data: { searchVolume } }),
      ]);
      ecrites += lot.length;
    }
  }
  return ecrites;
}
