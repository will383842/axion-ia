/**
 * Lectures de l'onglet « Aujourd'hui » : LECTURE SEULE (aucune écriture, aucun appel à un
 * fournisseur). Chaque source est lue séparément ; une panne rend `null` pour cette source.
 */
import { JOURS_FAITS, type ChangementLu, type DepenseLue, type TacheLue } from "./aujourdhui";
import type { PassageLu } from "./aujourdhui";
import { lirePagesModifiees, type LecteurArticles } from "./articles-modifies";
import { codeCauseEchec } from "./cause-echec";
import { estSuite, lirePassage } from "../inspection/passage";

const MS_JOUR = 86_400_000;

export interface LecteursAujourdhui {
  readonly seoModification: { findMany(a: unknown): Promise<unknown[]> };
  readonly providerConfig: { findMany(a: unknown): Promise<unknown[]> };
}

export async function lireChangementsRecents(
  prisma: Pick<LecteursAujourdhui, "seoModification"> & LecteurArticles,
  maintenant: Date,
): Promise<ChangementLu[] | null> {
  try {
    const lignes = (await prisma.seoModification.findMany({
      where: {
        etat: { in: ["appliquee", "mesuree", "annulee"] },
        appliqueeLe: { gte: new Date(maintenant.getTime() - JOURS_FAITS * MS_JOUR) },
      },
      orderBy: { appliqueeLe: "desc" },
      take: 50,
      select: {
        id: true,
        cibleType: true,
        cibleId: true,
        url: true,
        champ: true,
        etat: true,
        appliqueeLe: true,
      },
    })) as Array<{
      id: string;
      cibleType: string;
      cibleId: string;
      url: string | null;
      champ: string;
      etat: string;
      appliqueeLe: Date | null;
    }>;
    const pageDe = await lirePagesModifiees(prisma, lignes);
    return lignes
      .filter((l) => l.appliqueeLe)
      .map((l) => ({
        id: l.id,
        ...pageDe(l),
        champ: l.champ,
        etat: l.etat,
        appliqueeLe: l.appliqueeLe!.toISOString(),
      }));
  } catch {
    return null;
  }
}

export async function lireDepenses(
  prisma: Pick<LecteursAujourdhui, "providerConfig">,
): Promise<DepenseLue[] | null> {
  try {
    const lignes = (await prisma.providerConfig.findMany({
      where: { enabled: true },
      select: { provider: true, monthlyCapUsd: true, currentMonthSpentUsd: true },
    })) as Array<{ provider: string; monthlyCapUsd: unknown; currentMonthSpentUsd: unknown }>;
    return lignes.map((l) => ({
      fournisseur: l.provider,
      plafondUsd: Number(l.monthlyCapUsd),
      depenseUsd: Number(l.currentMonthSpentUsd),
    }));
  } catch {
    return null;
  }
}

/** Rendu par une tâche à plusieurs passages par jour (`coherence-plan`) une fois le jour terminé. */
const MOTIF_DEJA_FAIT = "deja_fait";

/** Ce que l'on lit d'une tâche terminée ou échouée dans la file (forme BullMQ minimale). */
export interface TravailFile {
  readonly name: string;
  readonly finishedOn?: number | undefined;
  readonly returnvalue?: unknown;
  readonly failedReason?: string | undefined;
}

/**
 * Dernier passage de chaque tâche d'après les travaux conservés (terminés + échoués). La file ne
 * garde qu'un historique court : une tâche sans trace rend `dernier: null` (« on ne sait pas »),
 * jamais « éteinte » ni « tout va bien ».
 */
export function passagesDepuisTravaux(
  reussis: ReadonlyArray<TravailFile>,
  echoues: ReadonlyArray<TravailFile>,
): TacheLue[] {
  const meilleur = new Map<string, PassageLu & { t: number }>();
  const noter = (
    j: TravailFile,
    issue: "fait" | "saute" | "echec",
    motif: string | null,
    interrompuApres?: number,
  ) => {
    if (typeof j.finishedOn !== "number") return;
    const actuel = meilleur.get(j.name);
    if (actuel && actuel.t >= j.finishedOn) return;
    meilleur.set(j.name, {
      t: j.finishedOn,
      quand: new Date(j.finishedOn).toISOString(),
      issue,
      motif,
      ...(interrompuApres === undefined ? {} : { interrompuApres }),
    });
  };
  for (const j of reussis) {
    const r = j.returnvalue as
      { issue?: unknown; motif?: unknown; interrompuApres?: unknown } | null | undefined;
    // `ignoree` (tâche inconnue de ce worker) et toute autre forme : pas un passage.
    if (r?.issue !== "fait" && r?.issue !== "saute") continue;
    // Le contrôle du jour est déjà terminé : c'est un travail fait, pas une tâche empêchée.
    const issue = r.issue === "saute" && r.motif === MOTIF_DEJA_FAIT ? "fait" : r.issue;
    const n = r.interrompuApres;
    const pages = typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : undefined;
    noter(
      j,
      issue,
      typeof r.motif === "string" ? r.motif : null,
      r.issue === "fait" ? pages : undefined,
    );
  }
  // Un CODE de cause seulement : l'erreur brute ne sort jamais d'ici.
  for (const j of echoues) noter(j, "echec", codeCauseEchec(j.failedReason));
  return [...meilleur].map(([cle, p]) => ({
    cle,
    dernier: {
      quand: p.quand,
      issue: p.issue,
      motif: p.motif,
      ...(p.interrompuApres === undefined ? {} : { interrompuApres: p.interrompuApres }),
    },
  }));
}

/** Un travail que la file tient encore : en train de tourner, ou en attente. */
export interface TravailOuvert {
  readonly id?: string | undefined;
  readonly name: string;
  /** Début de CE départ (remis à l'heure à chaque reprise). */
  readonly processedOn?: number | undefined;
}
export interface TravauxOuverts {
  readonly actifs: ReadonlyArray<TravailOuvert>;
  readonly enAttente: ReadonlyArray<TravailOuvert>;
  /** Hash du passage de l'inspection (`inspection/passage.ts`), qui survit aux coupures. */
  readonly passageInspection?: Readonly<Record<string, string>> | null;
}
/** Au-delà, un travail « actif » est une trace morte (worker disparu), pas un passage en cours. */
export const EN_COURS_MAX_MS = 12 * 3_600_000;

/**
 * Ajoute « en cours » aux tâches que la file tient. L'inspection coupée attend sa suite une minute : le
 * passage ouvert reste « en cours », depuis son vrai début et avec toutes ses pages.
 */
export function ajouterEnCours(
  taches: ReadonlyArray<TacheLue>,
  ouverts: TravauxOuverts,
  maintenant: Date,
): TacheLue[] {
  const enCours = new Map<string, NonNullable<TacheLue["enCours"]>>();
  const noter = (cle: string, debut: number | undefined, pages?: number): void => {
    if (debut === undefined || maintenant.getTime() - debut > EN_COURS_MAX_MS) return;
    enCours.set(cle, {
      depuis: new Date(debut).toISOString(),
      ...(pages === undefined ? {} : { pages }),
    });
  };
  for (const j of ouverts.actifs) noter(j.name, j.processedOn);
  const passage = lirePassage(ouverts.passageInspection);
  const actif = ouverts.actifs.find((j) => j.name === "inspection");
  const suite = ouverts.enAttente.some((j) => j.name === "inspection" && estSuite(j.id));
  // Un worker d'avant ce suivi ne tient pas le hash à jour : son job n'y est pas, le hash est ignoré.
  const suivi = actif ? estSuite(actif.id) || passage?.job === actif.id : suite;
  if (passage && !passage.fini && suivi) noter("inspection", passage.debut, passage.pages);

  const connues = new Set(taches.map((t) => t.cle));
  return [
    ...taches,
    ...[...enCours.keys()].filter((c) => !connues.has(c)).map((cle) => ({ cle, dernier: null })),
  ].map((t) => {
    const e = enCours.get(t.cle);
    return e ? { ...t, enCours: e } : t;
  });
}

export async function lireTaches(
  lireTravaux: () => Promise<{
    reussis: TravailFile[];
    echoues: TravailFile[];
    ouverts?: TravauxOuverts;
  }>,
  maintenant: Date = new Date(),
): Promise<TacheLue[] | null> {
  try {
    const { reussis, echoues, ouverts } = await lireTravaux();
    const taches = passagesDepuisTravaux(reussis, echoues);
    return ouverts ? ajouterEnCours(taches, ouverts, maintenant) : taches;
  } catch {
    return null;
  }
}
