/**
 * Port réel des connaissances internes : la base de connaissances en LECTURE seule, audience
 * publique, mêmes types que `generators/blog-from-title.ts`. Ne lève jamais (hors annulation du job).
 */

import { consigneJourneeIA } from "../../knowledge/journee-ia-fiche";
import { retrieveAvecMode } from "../../kb-client";
import { estAnnulationJob } from "../est-annulation-job";
import type { ConnaissancesInternes, PortConnaissances } from "../roles/connaissances";

export const PASSAGES_MAX = 8;

export const lireConnaissancesInternes: PortConnaissances = async ({ sujet, secteur }) => {
  const ficheJourneeIA = consigneJourneeIA(sujet);
  const sansBase = (mode: string, erreur?: string): ConnaissancesInternes => ({
    passages: [],
    mode,
    ...(erreur !== undefined ? { erreur } : {}),
    ficheJourneeIA,
  });
  if (process.env.DATABASE_URL?.includes("stub.invalid") === true) return sansBase("base factice");
  try {
    const r = await retrieveAvecMode({
      query: `Axion-IA ${sujet} ${secteur ?? ""}`.trim(),
      locale: "fr",
      k: PASSAGES_MAX,
      filters: {
        audiences: ["public"],
        types: ["industry_use_case", "case_study", "methodology", "guide"],
      },
      ...(secteur ? { sectorTagSlugs: [secteur] } : {}),
      mode: "hybrid",
    });
    return {
      passages: r.chunks.slice(0, PASSAGES_MAX).map((c) => ({
        type: c.type,
        titre: c.title,
        extrait: c.excerpt ?? "",
      })),
      mode: r.modeUtilise,
      ficheJourneeIA,
    };
  } catch (e) {
    if (estAnnulationJob(e)) throw e;
    return sansBase("indisponible", e instanceof Error ? e.message : "erreur");
  }
};
