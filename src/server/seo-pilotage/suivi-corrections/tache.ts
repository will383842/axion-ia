/**
 * Tâche `suivi-corrections` (V4-2) : compare, 7 et 28 jours après leur mise en ligne, l'état Google
 * des adresses corrigées. Hebdomadaire. MESURE SEULE : aucun appel externe, 0 $ d'IA.
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_SUIVI_CORRECTIONS_ENABLED="true"` EXACT, elle saute avant toute lecture.
 * Aucune migration. Écritures :
 * - `SeoOpportunite.details.suivi` et `etat` (`corrigee` | `a_revoir`, TEXTE), seulement sur une ligne
 *   encore « traitee » (`updateMany … WHERE etat = 'traitee'`) : une décision humaine
 *   (`validee_gsc`, `ecartee`) n'est JAMAIS écrasée ;
 * - la clé `seo:suivi-corrections` de `ContentGenConfig` : horodatage « mis à jour le » et état des
 *   chantiers déclarés par l'équipe dans ses rapports (qui n'ont pas de ligne `SeoOpportunite`).
 * Journal : des nombres, jamais une adresse.
 *
 * ÉCARTÉ DANS CETTE PR (plan L §4.4) : « À faire maintenant » (`lecture-unique/a-faire-maintenant.ts`) ne cite
 * pas encore la plus ancienne correction sans effet. À faire dans une PR suivante, une fois cette tâche allumée.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { buildStub, estTableAbsente } from "../interrupteur";
import {
  ADRESSES_MAX,
  ACTIONS_INDEXATION,
  JOURS_J7,
  ageJours,
  ajouterJours,
  decider,
  estActionIndexation,
  etatAdresse,
  jourParis,
  motifDeLaCorrection,
  type ActionIndexation,
  type EtatCorrection,
  type Suivi,
} from "./comparer";
import { lireObservations } from "./observations";

export const CLE_CONFIG_SUIVI = "seo:suivi-corrections";
export const PREFIXE_RAPPORT = "seo_equipe_rapport:";
const LIGNES_MAX = 500;
const RAPPORTS_MAX = 8;
const CHANTIERS_MAX = 100;
const RE_JOUR = /^\d{4}-\d{2}-\d{2}$/;

export function suiviCorrectionsActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_SUIVI_CORRECTIONS_ENABLED"] === "true";
}

type Deps = Pick<
  PrismaClient,
  "seoOpportunite" | "seoUrlConnue" | "gscInspection" | "contentGenConfig"
>;

export type IssueSuivi =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly suivies: number;
      readonly j7: number;
      readonly corrigees: number;
      readonly aRevoir: number;
    };

/** Etat d'un chantier d'un rapport, gardé dans la clé de la tâche. */
export interface EtatChantier {
  readonly etat: EtatCorrection | "validee_gsc";
  readonly suivi: Suivi;
  readonly adresses: number;
}

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Chemins du site seulement (« /… »), sans doublon, bornés. */
export function cheminsPropres(v: unknown): string[] {
  const l = Array.isArray(v) ? v : [];
  const out = new Set<string>();
  for (const x of l) {
    if (typeof x === "string" && x.startsWith("/") && x.length <= 1000) out.add(x);
    if (out.size >= ADRESSES_MAX) break;
  }
  return [...out];
}

/** Lit un `suivi` stocké : valeur inconnue ou mal formée ⇒ null (on repart de zéro, jamais d'un état inventé). */
export function lireSuivi(v: unknown): Suivi | null {
  if (!estObjet(v) || typeof v["depuis"] !== "string" || !RE_JOUR.test(v["depuis"])) return null;
  return v as unknown as Suivi;
}

interface Candidate {
  readonly id: string;
  readonly suivi: Suivi;
  /** Suivi déjà stocké (null à la première vue : l'ancre `depuis` doit alors être écrite). */
  readonly stocke: Suivi | null;
  readonly chemins: string[];
  readonly ecrire: (etat: EtatCorrection, suivi: Suivi) => Promise<void>;
}

async function evaluer(
  prisma: Deps,
  candidates: ReadonlyArray<Candidate>,
  maintenant: Date,
): Promise<{ j7: number; corrigees: number; aRevoir: number }> {
  const compte = { j7: 0, corrigees: 0, aRevoir: 0 };
  const dues = candidates.filter((c) => ageJours(c.suivi.depuis, maintenant) >= JOURS_J7);
  const obs = dues.length
    ? await lireObservations(
        prisma,
        dues.flatMap((c) => c.chemins),
      )
    : new Map();
  for (const c of candidates) {
    const due = ageJours(c.suivi.depuis, maintenant) >= JOURS_J7;
    const etats = due
      ? c.chemins.map((p) => etatAdresse(obs.get(p) ?? null, c.suivi.motif ?? null, c.suivi.depuis))
      : [];
    const d = due
      ? decider(c.suivi, etats, maintenant)
      : { suivi: c.suivi, etat: "traitee" as const };
    if (d.suivi.j7 && !c.suivi.j7) compte.j7++;
    if (d.etat === "corrigee") compte.corrigees++;
    if (d.etat === "a_revoir") compte.aRevoir++;
    // Écrit seulement ce qui change : un passage répété le même jour ne réécrit rien.
    if (JSON.stringify(d.suivi) !== JSON.stringify(c.stocke) || d.etat !== "traitee") {
      await c.ecrire(d.etat, d.suivi);
    }
  }
  return compte;
}

export async function tacheSuiviCorrections(deps: {
  readonly prisma: Deps;
  readonly maintenant?: Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}): Promise<IssueSuivi> {
  const env = deps.env ?? process.env;
  if (!suiviCorrectionsActif(env)) return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "build_stub" };
  const { prisma } = deps;
  const maintenant = deps.maintenant ?? new Date();

  let lignes;
  let rapports;
  let stampBrut;
  try {
    lignes = await prisma.seoOpportunite.findMany({
      where: { etat: "traitee" },
      orderBy: { misAJourLe: "asc" },
      take: LIGNES_MAX,
      select: { id: true, cible: true, details: true, misAJourLe: true },
    });
    rapports = await prisma.contentGenConfig.findMany({
      where: { key: { startsWith: PREFIXE_RAPPORT } },
      orderBy: { updatedAt: "desc" },
      take: RAPPORTS_MAX,
      select: { key: true, value: true },
    });
    stampBrut = await prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_SUIVI } });
  } catch (e) {
    console.error(
      `[suivi-corrections] lecture impossible : ${estTableAbsente(e) ? "table absente" : "erreur"}`,
    );
    return { issue: "saute", motif: "lecture_impossible" };
  }

  // 1) Lignes SeoOpportunite « traitee » dont l'action vise l'indexation.
  const candidates: Candidate[] = [];
  for (const l of lignes) {
    const details = estObjet(l.details) ? l.details : {};
    const action = details["action"];
    if (!estActionIndexation(action)) continue;
    const motif = motifDeLaCorrection(
      action as ActionIndexation,
      typeof details["motif"] === "string" ? details["motif"] : undefined,
    );
    const stocke = lireSuivi(details["suivi"]);
    const miseEnLigne = details["miseEnLigneLe"];
    // Date de départ : mise en ligne connue, sinon passage à « traitee » + 1 jour. Jamais `creeLe`.
    const depuis =
      stocke?.depuis ??
      (typeof miseEnLigne === "string" && RE_JOUR.test(miseEnLigne)
        ? miseEnLigne
        : ajouterJours(jourParis(l.misAJourLe), 1));
    const suivi: Suivi = stocke ?? { depuis, motif };
    const chemins = cheminsPropres(details["adresses"] ?? [l.cible]);
    candidates.push({
      id: l.id,
      suivi,
      stocke,
      chemins,
      ecrire: async (etat, nouveau) => {
        // `details` est RELU juste avant l'écriture : une autre tâche (ex. K10) a pu l'enrichir depuis la
        // lecture du début de passage, et le réécrire tel quel l'effacerait. Ligne plus « traitee » ⇒ rien.
        const frais = await prisma.seoOpportunite.findUnique({
          where: { id: l.id },
          select: { etat: true, details: true },
        });
        if (!frais || frais.etat !== "traitee") return;
        const detailsFrais = estObjet(frais.details) ? frais.details : details;
        await prisma.seoOpportunite.updateMany({
          where: { id: l.id, etat: "traitee" },
          data: { etat, details: { ...detailsFrais, suivi: nouveau } as never },
        });
      },
    });
  }

  // 2) Chantiers déclarés dans les rapports de l'équipe (état gardé dans la clé de la tâche).
  const ancien = estObjet(stampBrut?.value) ? stampBrut.value : {};
  const anciens = estObjet(ancien["chantiers"])
    ? (ancien["chantiers"] as unknown as Record<string, EtatChantier>)
    : {};
  const chantiers: Record<string, EtatChantier> = {};
  for (const r of rapports) {
    const chantiersRapport =
      estObjet(r.value) && estObjet(r.value["rapport"]) ? r.value["rapport"]["chantiers"] : null;
    if (!Array.isArray(chantiersRapport)) continue;
    chantiersRapport.forEach((c: unknown, i: number) => {
      if (!estObjet(c) || !estActionIndexation(c["action"])) return;
      const publie = c["publie_le"];
      const chemins = cheminsPropres(c["cibles"]);
      if (typeof publie !== "string" || !RE_JOUR.test(publie) || chemins.length === 0) return;
      const id = `${r.key}#${i}`;
      const deja = anciens[id];
      if (deja && deja.etat !== "traitee") {
        chantiers[id] = deja; // verdict rendu ou décision humaine : intact
        return;
      }
      const motif = motifDeLaCorrection(
        c["action"] as ActionIndexation,
        typeof c["motif"] === "string" ? c["motif"] : undefined,
      );
      const suivi = lireSuivi(deja?.suivi) ?? { depuis: publie, motif };
      chantiers[id] = { etat: "traitee", suivi, adresses: chemins.length };
      candidates.push({
        id,
        suivi,
        stocke: lireSuivi(deja?.suivi),
        chemins,
        ecrire: async (etat, nouveau) => {
          chantiers[id] = { etat, suivi: nouveau, adresses: chemins.length };
        },
      });
    });
  }

  // Un chantier dont le verdict est rendu (« corrigee », « a_revoir ») ou dont l'état est une décision humaine
  // (« validee_gsc ») reste dans la clé même si son rapport sort des `RAPPORTS_MAX` derniers : sinon il
  // quitterait la liste « À valider » et le compteur « validées ». Un chantier encore « traitee » dont le
  // rapport n'est plus lu n'a plus rien à comparer : il n'est pas repris.
  for (const [id, deja] of Object.entries(anciens)) {
    if (!(id in chantiers) && deja && deja.etat !== "traitee") chantiers[id] = deja;
  }

  let compte;
  try {
    compte = await evaluer(prisma, candidates, maintenant);
    const gardes = Object.entries(chantiers).slice(-CHANTIERS_MAX);
    const value = {
      majLe: maintenant.toISOString(),
      chantiers: Object.fromEntries(gardes),
    };
    await prisma.contentGenConfig.upsert({
      where: { key: CLE_CONFIG_SUIVI },
      create: {
        key: CLE_CONFIG_SUIVI,
        value: value as never,
        description: "Suivi des corrections (V4-2)",
      },
      update: { value: value as never },
    });
  } catch (e) {
    console.error(
      `[suivi-corrections] échec : ${estTableAbsente(e) ? "table absente" : e instanceof Error ? e.name : "erreur"}`,
    );
    return { issue: "saute", motif: "ecriture_impossible" };
  }
  return { issue: "fait", suivies: candidates.length, ...compte };
}

export { ACTIONS_INDEXATION };
