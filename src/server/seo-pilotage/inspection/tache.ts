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
import {
  CLE_PASSAGE_INSPECTION,
  DEPARTS_MAX_PASSAGE,
  ouvrirPassage,
  SEUIL_PROGRES,
  type RedisPassage,
} from "./passage";
import { magasinQuotaRedis, partRotation } from "./quota";
import { executerRotation, type BilanRotation, type ResultatInspection } from "./rotation";

type Prisma = Parameters<typeof chargerCandidats>[0];
type RedisComplet = RedisPassages & RedisPassage & Parameters<typeof magasinQuotaRedis>[0];

export interface BilanInspection extends BilanRotation {
  /** Pages contrôlées par TOUT le passage, coupures comprises (`inspectees` : par ce job seulement). */
  readonly pagesDuPassage: number;
}

const TRANCHE_MS = 1_000;
/** Une pause longue (recul) n'empêche pas l'arrêt propre : le worker n'a que 30 s pour rendre la main. */
async function attendreSansBloquer(ms: number, arret: (() => boolean) | undefined): Promise<void> {
  for (let reste = ms; reste > 0 && !arret?.(); reste -= TRANCHE_MS) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(reste, TRANCHE_MS)));
  }
}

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
  if (r.etat !== "ok") {
    return {
      etat: r.etat,
      ...(r.passager ? { passager: true } : {}),
      ...(r.attendreMs === undefined ? {} : { attendreMs: r.attendreMs }),
    };
  }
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
  /** Identifiant du job : dit si ce départ continue le passage ouvert. */
  readonly jobId?: string | undefined;
  /** Appelé une fois, quand ce départ a contrôlé assez de pages pour prouver que le passage avance. */
  readonly surProgres?: (() => Promise<unknown>) | undefined;
}): Promise<BilanInspection> {
  const maintenant = deps.maintenant ?? (() => new Date());
  const passage = await ouvrirPassage(deps.redis, deps.jobId ?? "", maintenant());
  if (passage.fini) {
    // Coupé entre la fin du contrôle et l'accusé de la file : rien à refaire.
    return {
      inspectees: 0,
      ecrites: 0,
      inchangees: 0,
      echecs: 0,
      enrichisEchecs: 0,
      arret: "fini",
      pagesDuPassage: passage.pages,
    };
  }
  if (passage.departs > DEPARTS_MAX_PASSAGE) {
    // Même formule que BullMQ : l'écran en connaît la cause (`cause-echec.ts`).
    throw new Error(`job started more than allowable limit (${DEPARTS_MAX_PASSAGE} par passage)`);
  }
  let pages = 0;
  const bilan = await executerRotation({
    magasinQuota: magasinQuotaRedis(deps.redis),
    maintenant,
    arretDemande: deps.arretDemande,
    // K4 : hors liste allumée ⇒ la rotation ne dispose plus que de 1 000 par jour (400 cédées).
    horsListeActif: inspectionHorsListeActive(),
    // P-dc-7 : échantillon par famille allumé ⇒ la rotation cède 50 de plus.
    famillesActif: inspectionFamillesActive(),
    appelsRestants: Math.max(
      0,
      partRotation(inspectionHorsListeActive(), inspectionFamillesActive()) - passage.appels,
    ),
    noterAppel: () => deps.redis.hincrby(CLE_PASSAGE_INSPECTION, "appels", 1),
    noterPage: async () => {
      const progres = ++pages === SEUIL_PROGRES;
      await deps.redis.hincrby(CLE_PASSAGE_INSPECTION, "pages", 1);
      if (progres) await deps.surProgres?.();
    },
    attendre: (ms) => attendreSansBloquer(ms, deps.arretDemande),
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
  if (bilan.arret === "fini" || bilan.arret === "quota_jour") {
    await deps.redis.hset(CLE_PASSAGE_INSPECTION, "fini", "1").catch(() => undefined);
  }
  return { ...bilan, pagesDuPassage: passage.pages + bilan.inspectees };
}
