/**
 * Tâche `inspection` du robot « pilotage SEO » (P5) : branche la rotation sur Prisma, Redis et
 * l'API d'inspection d'URL de Google. Chargé À LA DEMANDE par le worker (après l'interrupteur).
 */
import { gscInspecterUrlDetaille } from "../adaptateur/axion-server-content-gen-seo-gsc-client";

import { sendTelegram } from "../adaptateur/axion-lib-telegram";

import { CLE_ENRICHIS, detaillerEnrichis, resumerEnrichis } from "./enrichis";
import { depArchiveEnrichis, type PrismaEnrichis } from "./enrichis-archive";
import {
  accesLignes,
  chargerCandidats,
  resumerResultatsEnrichis,
  type RedisPassages,
} from "./donnees";
import { inspectionFamillesActive } from "./echantillon-familles";
import { inspectionHorsListeActive } from "./hors-liste";
import { cheminsEnAttenteReexploration } from "./reexploration";
import { magasinQuotaRedis } from "./quota";
import { executerRotation, type BilanRotation, type ResultatInspection } from "./rotation";

type Prisma = Parameters<typeof chargerCandidats>[0];
type RedisComplet = RedisPassages & Parameters<typeof magasinQuotaRedis>[0];

/** Alerte Telegram « canonique divergente » : ÉTEINTE sauf `INDEXATION_CANONIQUE_ALERT_ENABLED=true`. */
export function alerteCanoniqueActive(env: Readonly<Record<string, string | undefined>>): boolean {
  return env["INDEXATION_CANONIQUE_ALERT_ENABLED"] === "true";
}

function dateOuNull(v: string | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function inspecterAvecEtat(url: string): Promise<ResultatInspection> {
  const r = await gscInspecterUrlDetaille(url);
  if (r.etat !== "ok") return { etat: r.etat };
  const s = r.resultat?.indexStatusResult;
  return {
    etat: "ok",
    enrichis: resumerEnrichis(r.resultat?.richResultsResult),
    // Google omet `richResultsResult` quand la page n'a AUCUN résultat enrichi : l'absence, dans une
    // réponse réussie, est « aucun » (ligne `_aucun`) et non « inconnu ».
    detailEnrichis: detaillerEnrichis(
      (r.resultat?.richResultsResult ?? {}) as Parameters<typeof detaillerEnrichis>[0],
    ),
    resultat: {
      verdict: s?.verdict?.slice(0, 40) ?? null,
      couverture: s?.coverageState?.slice(0, 200) ?? null,
      canoniqueGoogle: s?.googleCanonical?.slice(0, 1000) ?? null,
      canoniqueDeclaree: s?.userCanonical?.slice(0, 1000) ?? null,
      dernierPassageRobot: dateOuNull(s?.lastCrawlTime),
      robotsTxtState: s?.robotsTxtState?.slice(0, 60) ?? null,
      pageFetchState: s?.pageFetchState?.slice(0, 60) ?? null,
      indexingState: s?.indexingState?.slice(0, 60) ?? null,
      // Le type de gsc-client ne décrit pas `items[].issues` : lecture élargie ici.
      resultatsEnrichis: resumerResultatsEnrichis(
        r.resultat?.richResultsResult as Parameters<typeof resumerResultatsEnrichis>[0],
      ),
    },
  };
}

export async function tacheInspection(deps: {
  readonly prisma: Prisma;
  readonly redis: RedisComplet;
  readonly maintenant?: () => Date;
  /** Vrai dès que le worker s'arrête (mise en ligne). */
  readonly arretDemande?: (() => boolean) | undefined;
}): Promise<BilanRotation> {
  const maintenant = deps.maintenant ?? (() => new Date());
  return executerRotation({
    magasinQuota: magasinQuotaRedis(deps.redis),
    maintenant,
    arretDemande: deps.arretDemande,
    // K4 : hors liste allumée ⇒ la rotation ne dispose plus que de 1 000 par jour (400 cédées).
    horsListeActif: inspectionHorsListeActive(),
    // P-dc-7 : échantillon par famille allumé ⇒ la rotation cède 50 de plus.
    famillesActif: inspectionFamillesActive(),
    attendre: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    chargerCandidats: async () => {
      const candidats = await chargerCandidats(deps.prisma, deps.redis, maintenant());
      // Lot 28 : les pages modifiées en attente de réexploration passent d'abord. Lecture
      // indisponible : rotation inchangée.
      try {
        const attente = await cheminsEnAttenteReexploration(
          deps.prisma as unknown as Parameters<typeof cheminsEnAttenteReexploration>[0],
          maintenant(),
        );
        if (attente.size === 0) return candidats;
        return candidats.map((c) =>
          attente.has(c.chemin) ? { ...c, reexplorationAttendue: true } : c,
        );
      } catch {
        return candidats;
      }
    },
    ...accesLignes(deps.prisma, deps.redis),
    inspecter: inspecterAvecEtat,
    noterEnrichis: async (chemin, r) => {
      await deps.redis.hset(CLE_ENRICHIS, chemin, JSON.stringify(r));
    },
    ...depArchiveEnrichis(deps.prisma as PrismaEnrichis, maintenant),
    ...(alerteCanoniqueActive(process.env)
      ? {
          alerterCanonique: async (a) => {
            await sendTelegram({
              tag: "MONITORING",
              silent: true,
              body:
                `*[⚠️ CANONIQUE_DIVERGENTE]* Google a choisi une autre page canonique pour ` +
                `\`${a.chemin}\`.\nGoogle : ${a.canoniqueGoogle}\nDéclarée : ${a.canoniqueDeclaree}`,
            });
          },
        }
      : {}),
  });
}
