/**
 * Lecture, écriture et retour arrière, derrière un dépôt injecté (l'adaptateur Prisma est dans
 * `scripts/carrieres/retrait-ancien-slogan-offres.ts`). Une seule transaction pour les 10 offres.
 */
import { detecterAnciensSlogans } from "../../../lib/contenu/interdits-publication";
import { SLUGS, empreintePlan, retirer } from "./plan";

export const ACTION_APPLY = "offres-retrait-slogan";
export const ACTION_RETOUR = "offres-retrait-slogan-retour";

export interface Offre {
  id: string;
  slug: string;
  bodyFr: string;
  updatedAt: Date;
  [champ: string]: unknown;
}

export interface LigneJournal {
  action: string;
  settingKey: string;
  oldValue: { bodyFr: string; updatedAt: string };
  newValue: { bodyFr: string };
  description: string;
}

interface Lecture {
  lireOffres(slugs: string[]): Promise<Offre[]>;
  /** Lignes les plus récentes d'abord. */
  lireJournal(action: string, description: string): Promise<LigneJournal[]>;
}

export interface Transaction extends Lecture {
  /** Rend le nombre de lignes écrites (0 si le texte ou la date a changé). */
  ecrire(e: { id: string; avant: string; apres: string; updatedAt: Date }): Promise<number>;
  journaliser(ligne: LigneJournal): Promise<void>;
}

export interface Depot extends Lecture {
  transaction<T>(f: (tx: Transaction) => Promise<T>): Promise<T>;
}

async function lireLesDix(lecture: Lecture): Promise<Offre[]> {
  const lues = await lecture.lireOffres([...SLUGS]);
  const problemes = SLUGS.flatMap((slug) => {
    const n = lues.filter((o) => o.slug === slug).length;
    return n === 1 ? [] : [`${slug} : ${n === 0 ? "absente" : "en double"}`];
  });
  if (problemes.length > 0 || lues.length !== SLUGS.length)
    throw new Error(`Refus global, rien d'écrit. ${problemes.join(" ; ")}`);
  return [...lues].sort((a, b) => (a.slug < b.slug ? -1 : 1));
}

/** Noms des champs AUTRES que `bodyFr` qui portent l'ancien slogan (signalement seul). */
function autresChamps(offre: Offre): string[] {
  return Object.entries(offre)
    .filter(([champ, v]) => {
      if (champ === "bodyFr" || v === null || v instanceof Date) return false;
      const texte = typeof v === "string" ? v : typeof v === "object" ? JSON.stringify(v) : "";
      return detecterAnciensSlogans(texte.replace(/<[^>]*>/g, "")).length > 0;
    })
    .map(([champ]) => champ);
}

export async function essaiABlanc(lecture: Lecture) {
  const lignes = (await lireLesDix(lecture)).map((offre) => {
    const retrait = retirer(offre.bodyFr, offre.slug);
    return {
      id: offre.id,
      slug: offre.slug,
      offre,
      retrait,
      avant: offre.bodyFr,
      apres: retrait.etat === "refus" ? offre.bodyFr : retrait.apres,
      updatedAt: offre.updatedAt,
      autresChamps: autresChamps(offre),
    };
  });
  const nombre = (etat: string) => lignes.filter((l) => l.retrait.etat === etat).length;
  return {
    lignes,
    sha: empreintePlan(lignes),
    aEcrire: nombre("a-ecrire"),
    dejaFait: nombre("deja-fait"),
    refus: nombre("refus"),
  };
}

export async function appliquer(depot: Depot, planSha: string): Promise<{ ecrits: number }> {
  return depot.transaction(async (tx) => {
    const plan = await essaiABlanc(tx);
    if (plan.dejaFait === SLUGS.length) return { ecrits: 0 };
    if (plan.refus > 0) throw new Error(`Refus : ${plan.refus} offre(s) en refus, rien d'écrit.`);
    if (plan.dejaFait > 0)
      throw new Error("Refus : mélange d'offres déjà faites et à écrire, rien d'écrit.");
    if (plan.sha !== planSha)
      throw new Error(
        `Empreinte du plan différente (demandée ${planSha}, lue ${plan.sha}) : rien d'écrit.`,
      );
    for (const l of plan.lignes) {
      const n = await tx.ecrire({
        id: l.id,
        avant: l.avant,
        apres: l.apres,
        updatedAt: l.updatedAt,
      });
      if (n !== 1) throw new Error(`${l.slug} : modifiée entre-temps, tout est annulé.`);
      await tx.journaliser({
        action: ACTION_APPLY,
        settingKey: `job_offer:${l.id}`,
        oldValue: { bodyFr: l.avant, updatedAt: l.updatedAt.toISOString() },
        newValue: { bodyFr: l.apres },
        description: `plan-sha=${planSha}`,
      });
    }
    return { ecrits: plan.lignes.length };
  });
}

export async function restaurer(depot: Depot, planSha: string): Promise<{ restaures: number }> {
  return depot.transaction(async (tx) => {
    const offres = await lireLesDix(tx);
    const journal = await tx.lireJournal(ACTION_APPLY, `plan-sha=${planSha}`);
    const paires = offres.map((offre) => {
      const sauvegarde = journal.find((l) => l.settingKey === `job_offer:${offre.id}`);
      if (!sauvegarde)
        throw new Error(`Refus : ${offre.slug} sans sauvegarde pour ce plan, rien d'écrit.`);
      return { offre, sauvegarde };
    });
    const intactes = (cote: "oldValue" | "newValue") =>
      paires.filter(
        ({ offre, sauvegarde }) =>
          offre.bodyFr === sauvegarde[cote].bodyFr &&
          offre.updatedAt.toISOString() === sauvegarde.oldValue.updatedAt,
      ).length;
    if (intactes("oldValue") === paires.length) return { restaures: 0 };
    if (intactes("newValue") !== paires.length)
      throw new Error("Refus global : un texte ou une date a changé depuis l'écriture.");
    for (const { offre, sauvegarde } of paires) {
      const n = await tx.ecrire({
        id: offre.id,
        avant: offre.bodyFr,
        apres: sauvegarde.oldValue.bodyFr,
        updatedAt: offre.updatedAt,
      });
      if (n !== 1) throw new Error(`${offre.slug} : modifiée entre-temps, tout est annulé.`);
      await tx.journaliser({
        action: ACTION_RETOUR,
        settingKey: `job_offer:${offre.id}`,
        oldValue: { bodyFr: offre.bodyFr, updatedAt: offre.updatedAt.toISOString() },
        newValue: { bodyFr: sauvegarde.oldValue.bodyFr },
        description: `plan-sha=${planSha}`,
      });
    }
    return { restaures: paires.length };
  });
}
