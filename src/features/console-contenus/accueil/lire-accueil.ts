// Lectures de l'accueil de la console contenus (lot L1 de F156). Lecture seule, aucune écriture.
// Chaque lecture tolère les bases factices du build (`.catch`) : l'accueil se rend toujours.

import { dayKeyInParis } from "@/lib/calendar-grid";
import { listCampaigns, type CampaignRow } from "@/server/actions/content-gen/coverage";
import { getKillSwitch } from "@/server/actions/content-gen/kill-switch";
import { listReviewPaginated } from "@/server/actions/content-gen/review";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import { seuilMinDepuisReglage } from "@/server/content-gen/quality/reglages-boucle-defauts";
import { lireCalendrier } from "../calendrier-io";
import type { JourCalendrier } from "../calendrier-donnees";
import { bornesSemaine } from "./bornes-semaine";

/** Nombre de pages de relecture parcourues au plus (50 fiches par page) pour compter les bloquées. */
const PAGES_RELECTURE_MAX = 10;
/** Cartes de campagnes affichées. */
const CAMPAGNES_AFFICHEES = 3;

export interface DonneesAccueil {
  /** Fiches en attente de relecture. */
  readonly aRelire: number;
  /** Fiches en attente dont la note qualité est sous le seuil. */
  readonly bloques: number;
  /** Campagnes en cours (total, même si seules trois cartes sont montrées). */
  readonly campagnesEnCours: number;
  readonly campagnes: ReadonlyArray<CampaignRow>;
  /** Articles publiés dans la semaine affichée. */
  readonly publiesSemaine: number;
  /** Les 7 jours de la semaine (lundi à dimanche, jours de Paris). */
  readonly semaine: ReadonlyArray<JourCalendrier>;
  /** Jour de Paris « AAAA-MM-JJ » de l'instant figé. */
  readonly aujourdhui: string;
  /** `true` si la génération est en pause (kill switch). */
  readonly enPause: boolean;
}

async function lireRelecture(): Promise<{ aRelire: number; bloques: number }> {
  const premiere = await listReviewPaginated("pending", 1).catch(() => null);
  if (!premiere) return { aRelire: 0, bloques: 0 };
  const reglage = await readContentGenConfigDirect<unknown>("quality_loop", {}).catch(() => ({}));
  const seuil = seuilMinDepuisReglage(reglage);
  let bloques = 0;
  let rows = premiere.rows;
  for (let p = 1; ; p++) {
    for (const r of rows) {
      if (r.jobQualityScore !== null && r.jobQualityScore < seuil) bloques++;
    }
    if (p >= premiere.totalPages || p >= PAGES_RELECTURE_MAX) break;
    const suite = await listReviewPaginated("pending", p + 1).catch(() => null);
    if (!suite) break;
    rows = suite.rows;
  }
  return { aRelire: premiere.total, bloques };
}

/** Lit tout l'accueil. `maintenant` : UN instant figé pour la requête. */
export async function lireAccueil(maintenant: Date): Promise<DonneesAccueil> {
  const aujourdhui = dayKeyInParis(maintenant);
  const { debut, fin } = bornesSemaine(aujourdhui);
  const [relecture, campagnes, semaine, kill] = await Promise.all([
    lireRelecture(),
    listCampaigns({ status: "running", pageSize: CAMPAGNES_AFFICHEES }).catch(() => null),
    lireCalendrier(debut, fin, maintenant).catch(() => [] as ReadonlyArray<JourCalendrier>),
    getKillSwitch().catch(() => ({ active: false })),
  ]);
  const publiesSemaine = semaine.reduce(
    (n, j) => n + j.elements.filter((e) => e.etat === "publie").length,
    0,
  );
  return {
    aRelire: relecture.aRelire,
    bloques: relecture.bloques,
    campagnesEnCours: campagnes?.total ?? 0,
    campagnes: campagnes?.rows ?? [],
    publiesSemaine,
    semaine,
    aujourdhui,
    enPause: kill.active === true,
  };
}
