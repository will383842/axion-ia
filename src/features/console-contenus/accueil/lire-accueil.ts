// Lectures de l'accueil de la console contenus (lot L1 de F156). Lecture seule, aucune écriture.
//
// Aucune panne n'est avalée : si la base est tombée, la lecture lève et la page tombe sur
// `error.tsx` de la console. Un `.catch` qui rendrait zéro ferait afficher « Tout est à jour » à tort.
// Lectures directes (pas de server action) : le layout admet tous les rôles qui « peuvent consulter »,
// alors que `requireAdmin` des actions content-gen en refuserait certains.

import { prisma } from "@/lib/prisma";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import { seuilMinDepuisReglage } from "@/server/content-gen/quality/reglages-boucle-defauts";
import { aujourdhuiParis, debutSemaineLundi } from "../dates-paris";
import type { JourCalendrier } from "../calendrier-donnees";
import { compterARelire, compterMenu, lireCalendrier } from "../contrat-serveur";

/** Cartes de campagnes affichées. */
const CAMPAGNES_AFFICHEES = 3;

export interface CampagneVue {
  readonly id: string;
  readonly name: string;
  readonly publishedCount: number;
  readonly totalTargetCount: number;
  readonly endDate: Date | null;
}

export interface DonneesAccueil {
  /** Contenus à relire : le chiffre de la pastille du menu. */
  readonly aRelire: number;
  /** Fiches de la file de relecture en attente dont la note qualité est sous le seuil. */
  readonly bloques: number;
  /** Campagnes en cours, archivées exclues : le chiffre de la pastille du menu. */
  readonly campagnesEnCours: number;
  readonly campagnes: ReadonlyArray<CampagneVue>;
  /** Articles publiés dans la semaine affichée. */
  readonly publiesSemaine: number;
  /** Les 7 jours de la semaine (lundi à dimanche, jours de Paris). */
  readonly semaine: ReadonlyArray<JourCalendrier>;
  /** Jour de Paris « AAAA-MM-JJ » de l'instant figé. */
  readonly aujourdhui: string;
  /** `true` si la génération est en pause (kill switch). */
  readonly enPause: boolean;
}

/** Le dimanche de la semaine : lundi + 6 jours (« AAAA-MM-JJ »). */
function lundiPlus6(lundi: string): string {
  const d = new Date(`${lundi}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 6);
  return d.toISOString().slice(0, 10);
}

/** Lit tout l'accueil. `maintenant` : UN instant figé pour la requête. */
export async function lireAccueil(maintenant: Date): Promise<DonneesAccueil> {
  const aujourdhui = aujourdhuiParis(maintenant);
  const lundi = debutSemaineLundi(aujourdhui);
  const dimanche = lundiPlus6(lundi);

  const [aRelire, menu, campagnes, seuilBrut, kill, semaine] = await Promise.all([
    compterARelire(),
    compterMenu(),
    prisma.coverageCampaign.findMany({
      where: { status: "running", archivedAt: null },
      select: {
        id: true,
        name: true,
        publishedCount: true,
        totalTargetCount: true,
        endDate: true,
      },
      orderBy: { startedAt: "desc" },
      take: CAMPAGNES_AFFICHEES,
    }),
    readContentGenConfigDirect<unknown>("quality_loop", {}),
    readContentGenConfigDirect<{ active?: boolean }>("kill_switch", { active: false }),
    lireCalendrier(lundi, dimanche),
  ]);

  const seuil = seuilMinDepuisReglage(seuilBrut);
  const bloques = await prisma.reviewQueue.count({
    where: { status: "pending", job: { qualityScore: { lt: seuil } } },
  });

  const publiesSemaine = semaine.reduce(
    (n, j) => n + j.elements.filter((e) => e.etat === "publie").length,
    0,
  );
  return {
    aRelire,
    bloques,
    campagnesEnCours: menu.campagnesEnCours,
    campagnes,
    publiesSemaine,
    semaine,
    aujourdhui,
    enPause: kill.active === true,
  };
}
