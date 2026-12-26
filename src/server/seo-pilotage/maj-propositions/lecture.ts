/**
 * Lecture des opportunités de contenu pour la source « maj-articles » (lot 22). Lecture seule,
 * dernier calcul seulement.
 * - détecteur « e » (déclin), action `mise_a_jour` → `declin` ;
 * - détecteur « a » (bien classée), action `mise_a_jour`, ET page absente des URL citées par le
 *   panel GEO des 60 derniers jours → `bien_classee_jamais_citee`. Sans aucune ligne de panel on ne
 *   prétend pas « jamais citée » : rien n'est proposé pour cette source.
 * Seuls les articles du blog (`/fr/blog/<slug>`) sont retenus ; jamais le texte d'une requête.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import type { OpportuniteContenu } from "../adaptateur/axion-server-content-gen-quality-source-opportunites";
import { slugArticleDeCible } from "../actions/proposer-tache";
import { semaineDuDernierCalcul } from "../opportunites/pistes-ouvertes";

type Base = Pick<PrismaClient, "seoOpportunite" | "geoPanelReponse">;

const LIGNES_LUES = 200;
const JOURS_PANEL = 60;

const nombre = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export async function lireOpportunitesContenu(
  prisma: Base,
  maintenant: Date = new Date(),
): Promise<OpportuniteContenu[]> {
  const semaine = await semaineDuDernierCalcul(prisma);
  if (!semaine) return [];
  const lignes = await prisma.seoOpportunite.findMany({
    where: { etat: "ouverte", semaine, detecteur: { in: ["e", "a"] } },
    orderBy: { priorite: "desc" },
    take: LIGNES_LUES,
  });
  const panel = await prisma.geoPanelReponse.findMany({
    where: { date: { gte: new Date(maintenant.getTime() - JOURS_PANEL * 86_400_000) } },
    select: { urlsCitees: true },
    take: 5000,
  });
  const cites = panel
    .flatMap((r) => (Array.isArray(r.urlsCitees) ? r.urlsCitees : []))
    .filter((u): u is string => typeof u === "string");
  const out: OpportuniteContenu[] = [];
  for (const l of lignes) {
    const d =
      typeof l.details === "object" && l.details !== null && !Array.isArray(l.details)
        ? (l.details as Record<string, unknown>)
        : {};
    if (d["action"] !== "mise_a_jour" || l.cible.includes("#")) continue;
    const slug = slugArticleDeCible(l.cible);
    if (!slug) continue;
    const base = {
      slug,
      gainClics: nombre(d["gainClics"]),
      confiance: nombre(d["confiance"]),
      motif: typeof d["motif"] === "string" ? d["motif"].slice(0, 200) : "",
    };
    if (l.detecteur === "e") {
      out.push({ ...base, source: "declin" });
    } else if (cites.length > 0 && !cites.some((u) => u.includes(`/blog/${slug}`))) {
      out.push({ ...base, source: "bien_classee_jamais_citee" });
    }
  }
  return out;
}
