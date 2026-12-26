/**
 * Pilotage SEO & IA — lectures SEULES pour l'écran de la console (P8).
 * Aucune écriture, aucun appel à un fournisseur. Réservé à super_admin, admin et editor (`requireAdmin`) : l'écran montre le texte brut des requêtes.
 */
"use server";

import {
  lireApparencesJour,
  type VueApparences,
} from "@/server/seo-pilotage/lecture-unique/apparences";
import {
  lirePagesTemoins,
  type VuePagesTemoins,
} from "@/server/seo-pilotage/lecture-unique/pages-temoins";
import { prisma } from "@/lib/prisma";
import {
  serieEnrichisParType,
  type SerieEnrichis,
} from "@/server/seo-pilotage/lecture-unique/enrichis";
import { archiveApparencesActive } from "@/server/seo-pilotage/ingestion/apparences-archive";
import { requireAdmin } from "./_auth";
import { exigerAdministrateur } from "@/server/equipe-garde";
import {
  sourceOpportunitesActive,
  type PropositionMaj,
} from "@/server/content-gen/quality/source-opportunites";
import {
  lireAValider,
  SEMAINES_A_L_ECRAN,
  semainesRecentes,
} from "@/server/seo-pilotage/maj-propositions/stockage";
import type { ModelePilotage } from "@/server/seo-pilotage/ecran/modele";
import { lireModelePilotage } from "@/server/seo-pilotage/ecran/lecture";
import {
  lireIndexation,
  lireSitemapsEcran,
  type IndexationEcran,
  type SitemapsEcran,
} from "@/server/seo-pilotage/ecran/indexation";
import {
  lireAmeliorations,
  type AmeliorationsEcran,
} from "@/server/seo-pilotage/ameliorations/rapports";
import {
  lireBingSemaines,
  lireIndexNowJours,
  lirePanelIa,
  type PanelIaEcran,
  lireReleveBing,
  type ReleveBingEcran,
  lireRobotsIa,
  type BingSemaines,
  type IndexNowJours,
  type RobotsIa,
} from "@/server/seo-pilotage/lecture-unique/ia-bing";
import { panelGeoV2Actif } from "@/server/content-gen/seo/panel-geo/tirages";
import { lireSuiviBing, type ResumeSuiviBing } from "@/server/seo-pilotage/bing/temoin";
import {
  lireSourcesEcran,
  type SourcesEcran,
} from "@/server/seo-pilotage/sources-trafic/historique";
import {
  clarityActif,
  lireClarityEcran,
  type ClarityEcran,
} from "@/server/seo-pilotage/clarity/tache";
import { CLE_INSTANTANE_SOURCES_TRAFIC } from "@/server/seo-pilotage/sources-trafic/tache";
import {
  lireIaApi,
  type LectureIaApi,
} from "@/server/seo-pilotage/lecture-unique/ia-generative-api";
import {
  lireProspectsObjectifs,
  type ProspectsObjectifs,
} from "@/server/seo-pilotage/lecture-unique/prospects-objectifs";
import {
  lireIaGenerative,
  type IaGenerative,
} from "@/server/seo-pilotage/lecture-unique/ia-generative";
import {
  lireGeoConcurrents,
  lireSaisieConcurrents,
  type GeoConcurrents,
} from "@/server/seo-pilotage/lecture-unique/geo-concurrents";
import {
  lireCalendrierGoogle,
  type CalendrierGoogle,
} from "@/server/seo-pilotage/lecture-unique/calendrier-google";
import {
  lireRequeteProspect,
  type EstimationRequeteProspect,
} from "@/server/seo-pilotage/lecture-unique/requete-prospect";
import {
  lireOpportunitesParValeur,
  type OpportunitePageValeur,
} from "@/server/seo-pilotage/lecture-unique/opportunites-valeur";
import { lireAlertesValeur } from "@/server/seo-pilotage/lecture-unique/alertes-valeur";
import { lireEtalonnage } from "@/server/seo-pilotage/lecture-unique/etalonnage-indexation";
import {
  lireMotifs,
  lireJournalMotifs,
  type VueMotifs,
} from "@/server/seo-pilotage/lecture-unique/motifs";
import {
  lireCorrections,
  type VueCorrections,
} from "@/server/seo-pilotage/propositions-motifs/lecture";
import { lireObjectifs, type VueObjectifs } from "@/server/seo-pilotage/lecture-unique/objectifs";
import { lireDecisions, type DecisionsEcran } from "@/server/seo-pilotage/ecran/decisions";
import {
  construireAujourdhui,
  type EntreeAujourdhui,
  type VueAujourdhui,
} from "@/server/seo-pilotage/ecran/aujourdhui";
import {
  lireChangementsRecents,
  lireDepenses,
  lireTaches,
} from "@/server/seo-pilotage/ecran/aujourdhui-lecture";
import {
  CLE_DERNIERS_PASSAGES,
  travauxDepuisPassages,
} from "@/server/seo-pilotage/derniers-passages";
import { CLE_PASSAGE_INSPECTION } from "@/server/seo-pilotage/inspection/passage";
import { lireHoraire } from "@/server/seo-pilotage/ecran/horaire";
import { lireDernieresDonnees } from "@/server/seo-pilotage/lecture-unique/dernieres-donnees";

export async function chargerPilotageSeo(
  options: { type?: string | undefined } = {},
): Promise<ModelePilotage> {
  await requireAdmin();
  return lireModelePilotage({
    prisma,
    type: typeof options.type === "string" ? options.type.slice(0, 40) : undefined,
    aujourdhui: new Date().toISOString().slice(0, 10),
  });
}

/** Propositions en attente et modifications en mesure. `null` = indisponible. */
export async function chargerDecisionsSeo(): Promise<DecisionsEcran | null> {
  await requireAdmin();
  return lireDecisions(prisma);
}

/** Lot 22 : propositions de mise à jour d'articles à valider. `null` = indisponible ; éteint = liste vide. */
export async function chargerMajArticlesAValider(): Promise<{
  readonly actif: boolean;
  readonly lignes: ReadonlyArray<PropositionMaj>;
} | null> {
  await requireAdmin();
  if (!sourceOpportunitesActive()) return { actif: false, lignes: [] };
  try {
    const { redis } = await import("@/lib/redis");
    return {
      actif: true,
      lignes: await lireAValider(redis, semainesRecentes(new Date(), SEMAINES_A_L_ECRAN)),
    };
  } catch {
    return null;
  }
}

/** Onglet « Indexation » (lot 6). `null` = indisponible. */
export async function chargerIndexationSeo(): Promise<IndexationEcran | null> {
  await requireAdmin();
  const { redis } = await import("@/lib/redis");
  return lireIndexation({ prisma, redis });
}

/** Onglet « Google » : rapports « Améliorations » (O9-r), éteint par défaut. */
export async function chargerAmeliorationsSeo(): Promise<AmeliorationsEcran> {
  await requireAdmin();
  return lireAmeliorations({ prisma });
}

/** Onglet « Google » : motifs d'exclusion par jour (K5). `null` = indisponible ou pas encore de relevé. */
export async function chargerMotifsSeo(): Promise<VueMotifs | null> {
  await requireAdmin();
  return lireMotifs({ prisma });
}

/** Onglet « Équipe » : corrections d'indexation proposées (K10). `null` = indisponible. */
export async function chargerCorrectionsIndexation(): Promise<VueCorrections | null> {
  await requireAdmin();
  return lireCorrections(prisma);
}

/** Sitemaps lus chez Google (lot 10), éteint par défaut. */
export async function chargerSitemapsSeo(): Promise<SitemapsEcran> {
  await requireAdmin();
  const { gscListerSitemaps } = await import("@/server/content-gen/seo/gsc-client");
  return lireSitemapsEcran({ lister: () => gscListerSitemaps() });
}

/**
 * Onglet « Aujourd'hui » : lit chaque source séparément (une panne = `null` pour elle seule) puis
 * construit la vue par la fonction pure. Lecture seule.
 */
export async function chargerAujourdhui(
  source: EntreeAujourdhui["source"],
): Promise<VueAujourdhui> {
  await requireAdmin();
  const maintenant = new Date();
  const [
    decisions,
    indexation,
    maj,
    changements,
    depenses,
    taches,
    etalonnage,
    journalMotifs,
    valeurs,
    horaire,
    donnees,
  ] = await Promise.all([
    lireDecisions(prisma),
    chargerIndexationSeo().catch(() => null),
    chargerMajArticlesAValider().catch(() => null),
    lireChangementsRecents(prisma, maintenant),
    lireDepenses(prisma),
    lireTaches(async () => {
      const { Queue } = await import("bullmq");
      const { getBullConnection } = await import("@/server/queue/connection");
      const connexion = getBullConnection();
      if (!connexion) throw new Error("file indisponible");
      const file = new Queue("seo-pilotage", { connection: connexion });
      try {
        const [reussis, echoues, actifs, enAttente] = await Promise.all([
          file.getJobs(["completed"], 0, 199, false),
          file.getJobs(["failed"], 0, 199, false),
          file.getJobs(["active"], 0, 19, false),
          file.getJobs(["delayed", "waiting"], 0, 199, false),
        ]);
        // La file oublie une réussite en quelques heures : le dernier passage de chaque tâche est gardé à part.
        const client = await file.client;
        const gardes = travauxDepuisPassages(await client.hgetall(CLE_DERNIERS_PASSAGES));
        const passageInspection = await client.hgetall(CLE_PASSAGE_INSPECTION);
        return {
          reussis: [...reussis, ...gardes],
          echoues,
          ouverts: { actifs, enAttente, passageInspection },
        };
      } finally {
        await file.close().catch(() => undefined);
      }
    }),
    lireEtalonnage(prisma, maintenant),
    lireJournalMotifs(prisma),
    lireAlertesValeur(prisma),
    lireHoraire(prisma, maintenant),
    lireDernieresDonnees(prisma),
  ]);
  const vue = construireAujourdhui({
    motifs:
      journalMotifs === null
        ? null
        : { nouveaux: journalMotifs.nouveaux.length, entrees: journalMotifs.entrees.nombre },
    maintenant: maintenant.toISOString(),
    source,
    changements,
    propositions: decisions === null ? null : decisions.propositions.length,
    majArticles: maj === null ? null : maj.actif ? maj.lignes.length : "eteint",
    taches,
    donnees,
    indexation,
    depenses,
    etalonnage,
    ...(valeurs === undefined ? {} : { valeurs }),
    ...(archiveApparencesActive() ? { apparencesQuotidiennes: true } : {}),
  });
  return horaire === null ? vue : { ...vue, horaire };
}

/** Onglet « IA et Bing » : chaque source est lue séparément (`null` = illisible). Lecture seule. */
export interface DonneesIaBing {
  /** G7 : imports « IA générative » (Google) et « AI Performance » (Bing). */
  readonly iaGenerative?: IaGenerative;
  /** P-gsc-2 : relevé « IA générative » par l'API Search Console (`null` = illisible). */
  readonly iaGoogleApi?: LectureIaApi | null;
  /** G8 : concurrents dans les réponses d'IA (`null` = illisible). */
  readonly geoConcurrents?: GeoConcurrents | null;
  /** G8 : liste saisie, pour le formulaire (`null` = illisible). */
  readonly saisieConcurrents?: { actif: boolean; texte: string } | null;
  readonly robots: RobotsIa | null;
  readonly bing: BingSemaines | null;
  readonly indexNow: IndexNowJours | null;
  /** P-bing-5 : absent tant que `BING_RELEVE_ENABLED` est éteint ; `null` = illisible. */
  readonly releveBing?: ReleveBingEcran | null;
  /** R18 : absent tant que `SOURCES_TRAFIC_ENABLED` est éteint ; `null` = illisible. */
  readonly sources?: SourcesEcran | null;
  /** P-bing-6 : demandes à Bing face au témoin (`null` = illisible). L'interrupteur est au worker. */
  readonly temoinBing?: ResumeSuiviBing | null;
  /** P-ia-5 : absent tant que `PANEL_GEO_V2_ENABLED` est éteint ; `null` = illisible. */
  readonly panelIa?: PanelIaEcran | null;
}

/** Onglet « Google » : calendrier des mises à jour et baisses expliquées. */
export async function chargerCalendrierGoogle(): Promise<CalendrierGoogle> {
  await requireAdmin();
  return lireCalendrierGoogle(prisma, new Date());
}

/** Onglet « Google » : archive des résultats enrichis (P-mesure-2). `null` = illisible. */
export async function chargerResultatsEnrichis(): Promise<VueApparences | null> {
  await requireAdmin();
  return lireApparencesJour(prisma, new Date());
}

/** Onglet « Prospects » : gêne par page (R19). `undefined` = éteint, `null` = illisible. */
export async function chargerClarity(): Promise<ClarityEcran | null | undefined> {
  await requireAdmin();
  if (!clarityActif()) return undefined;
  return lireClarityEcran(prisma, new Date());
}

/** Onglet « Santé » : pages témoins (G6). `undefined` = jamais passée. */
export async function chargerPagesTemoins(): Promise<VuePagesTemoins | undefined> {
  await requireAdmin();
  return lirePagesTemoins(prisma);
}

/** Onglet « Google » : résultats enrichis lus à l'inspection (P-mesure-3). `null` = illisible. */
export async function chargerEnrichisInspection(): Promise<SerieEnrichis | null> {
  await requireAdmin();
  return serieEnrichisParType(prisma, new Date());
}

/** Onglet « Google » : estimation requête → prospect (toujours « estimé », aucune donnée personnelle). */
export async function chargerRequeteProspect(): Promise<EstimationRequeteProspect> {
  await exigerAdministrateur(); // données de personnes (demandes de contact) : admin seulement
  return lireRequeteProspect(prisma, new Date());
}

/**
 * Onglet « Santé » : pages à pistes classées par valeur prospects. La valeur estimée du lot G3 n'est
 * pas encore branchée (`valeurs` absent) : le classement retombe sur les affichages en position 5 à 20.
 */
export async function chargerOpportunitesValeur(): Promise<OpportunitePageValeur[]> {
  await requireAdmin();
  return lireOpportunitesParValeur(prisma, new Date());
}

/** Onglet « Santé » : les six objectifs chiffrés et leur tendance (G14). */
export async function chargerObjectifs(): Promise<VueObjectifs> {
  await requireAdmin();
  return lireObjectifs(prisma, new Date());
}

export async function chargerIaBing(): Promise<DonneesIaBing> {
  await requireAdmin();
  const maintenant = new Date();
  const [robots, bing, indexNow, iaGenerative, geoConcurrents, saisieConcurrents, iaGoogleApi] =
    await Promise.all([
      lireRobotsIa(prisma, maintenant),
      lireBingSemaines(prisma, maintenant),
      lireIndexNowJours(prisma, maintenant),
      lireIaGenerative(prisma, maintenant),
      lireGeoConcurrents(prisma, maintenant),
      lireSaisieConcurrents(prisma),
      lireIaApi(prisma, maintenant),
    ]);
  return {
    robots,
    bing,
    indexNow,
    iaGenerative,
    geoConcurrents,
    saisieConcurrents,
    ...(process.env["BING_RELEVE_ENABLED"] === "true"
      ? { releveBing: await lireReleveBing(prisma as never, maintenant) }
      : {}),
    ...(process.env["SOURCES_TRAFIC_ENABLED"] === "true"
      ? {
          sources: await lireSourcesEcran(
            prisma as never,
            CLE_INSTANTANE_SOURCES_TRAFIC,
            maintenant,
          ),
        }
      : {}),
    iaGoogleApi,
    temoinBing: await lireSuiviBing(prisma),
    ...(panelGeoV2Actif() ? { panelIa: await lirePanelIa(prisma, maintenant) } : {}),
  };
}

/** Onglet « Prospects » (G1) : conversions par page d'arrivée × objectif. `null` = illisible. Lecture seule. */
export async function chargerProspectsObjectifs(): Promise<ProspectsObjectifs | null> {
  await requireAdmin();
  return lireProspectsObjectifs(prisma, new Date());
}
