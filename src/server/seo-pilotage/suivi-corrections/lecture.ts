/**
 * Lecture du suivi des corrections (V4-2) pour la console ET le dossier de passage : UNE seule
 * fonction, donc un seul chiffre. LECTURE SEULE. Une source illisible rend « indisponible »,
 * jamais zéro ; une tâche qui n'a encore jamais tourné rend `majLe: null` (état vide, pas « tout va bien »).
 *
 * Contenu : aucune requête de recherche ; des motifs (libellés fixes), des nombres, des dates, et
 * au plus 200 chemins du site (corrections « à revoir »).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { libelleMotif } from "../motifs";
import { ADRESSES_MAX, estActionIndexation, type Suivi } from "./comparer";
import { CLE_CONFIG_SUIVI, cheminsPropres, lireSuivi, type EtatChantier } from "./tache";

/** « Périmé » au-delà de deux cadences (la tâche est hebdomadaire). */
export const PEREMPTION_JOURS = 14;
const LIGNES_LUES = 1000;
export const ETATS_SUIVIS = ["traitee", "corrigee", "a_revoir", "validee_gsc"] as const;
type EtatSuivi = (typeof ETATS_SUIVIS)[number];

export interface GroupeMotif {
  /** Code canonique du motif, null = « non précisé ». */
  readonly motif: string | null;
  readonly libelle: string;
  readonly adresses: number;
  /** Plus ancienne date de mise en ligne du groupe (AAAA-MM-JJ). */
  readonly depuis: string;
}

export interface CorrectionARevoir extends GroupeMotif {
  /** Chemins concernés (corrections de la console seulement, bornés). */
  readonly chemins: ReadonlyArray<string>;
}

export interface SuiviCorrectionsLu {
  readonly etat: "ok";
  readonly majLe: string | null;
  readonly perime: boolean;
  readonly compteurs: {
    readonly suivies: number;
    readonly corrigees: number;
    readonly aRevoir: number;
    readonly validees: number;
  };
  readonly aValider: ReadonlyArray<GroupeMotif>;
  readonly aRevoir: ReadonlyArray<CorrectionARevoir>;
}
export type ResultatSuivi = SuiviCorrectionsLu | { readonly etat: "indisponible" };

type Deps = Pick<PrismaClient, "seoOpportunite" | "contentGenConfig">;

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

interface Brute {
  readonly etat: EtatSuivi;
  readonly suivi: Suivi;
  readonly adresses: number;
  readonly chemins: ReadonlyArray<string>;
}

function grouper<T extends Brute>(
  l: ReadonlyArray<T>,
): Map<string, { motif: string | null; adresses: number; depuis: string; chemins: string[] }> {
  const m = new Map<
    string,
    { motif: string | null; adresses: number; depuis: string; chemins: string[] }
  >();
  for (const b of l) {
    const motif = b.suivi.motif ?? null;
    const cle = motif ?? "";
    const g = m.get(cle) ?? { motif, adresses: 0, depuis: b.suivi.depuis, chemins: [] };
    // « adresses » mélange deux sens, voulu pour la phrase affichée : pour une correction « corrigee » avec
    // un relevé J+28, c'est le nombre d'adresses effectivement corrigées (`j28.adressesCorrigees`) ; pour
    // les autres états, c'est le total suivi. Ne pas relire ce champ comme un total homogène.
    g.adresses +=
      b.suivi.j28?.adressesCorrigees && b.etat === "corrigee"
        ? b.suivi.j28.adressesCorrigees
        : b.adresses;
    if (b.suivi.depuis < g.depuis) g.depuis = b.suivi.depuis;
    for (const c of b.chemins) if (g.chemins.length < ADRESSES_MAX) g.chemins.push(c);
    m.set(cle, g);
  }
  return m;
}

const libelle = (motif: string | null): string =>
  motif === null ? "Motif non précisé" : libelleMotif(motif);

export async function lireSuiviCorrections(
  prisma: Deps,
  maintenant: Date = new Date(),
): Promise<ResultatSuivi> {
  try {
    const lignes = await prisma.seoOpportunite.findMany({
      where: { etat: { in: [...ETATS_SUIVIS] } },
      orderBy: { misAJourLe: "desc" },
      take: LIGNES_LUES,
      select: { cible: true, etat: true, details: true },
    });
    const stamp = await prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_SUIVI } });
    const brutes: Brute[] = [];
    for (const l of lignes) {
      const d = estObjet(l.details) ? l.details : null;
      const suivi = d ? lireSuivi(d["suivi"]) : null;
      if (!d || !estActionIndexation(d["action"]) || !suivi) continue;
      const chemins = cheminsPropres(d["adresses"] ?? [l.cible]);
      brutes.push({ etat: l.etat as EtatSuivi, suivi, adresses: chemins.length, chemins });
    }
    const v = estObjet(stamp?.value) ? stamp.value : {};
    const majLe = typeof v["majLe"] === "string" ? v["majLe"] : null;
    const chantiers = estObjet(v["chantiers"])
      ? (v["chantiers"] as unknown as Record<string, EtatChantier>)
      : {};
    for (const c of Object.values(chantiers)) {
      const suivi = lireSuivi(c?.suivi);
      if (suivi && (ETATS_SUIVIS as ReadonlyArray<string>).includes(c.etat)) {
        brutes.push({
          etat: c.etat as EtatSuivi,
          suivi,
          adresses: Number.isFinite(c.adresses) ? c.adresses : 0,
          chemins: [],
        });
      }
    }
    const n = (e: EtatSuivi) => brutes.filter((b) => b.etat === e).length;
    const aValider = [...grouper(brutes.filter((b) => b.etat === "corrigee")).values()].map(
      (g): GroupeMotif => ({
        motif: g.motif,
        libelle: libelle(g.motif),
        adresses: g.adresses,
        depuis: g.depuis,
      }),
    );
    const aRevoir = [...grouper(brutes.filter((b) => b.etat === "a_revoir")).values()]
      .map((g): CorrectionARevoir => ({
        motif: g.motif,
        libelle: libelle(g.motif),
        adresses: g.adresses,
        depuis: g.depuis,
        chemins: g.chemins,
      }))
      .sort((a, b) => a.depuis.localeCompare(b.depuis));
    const age = majLe ? (maintenant.getTime() - Date.parse(majLe)) / 86_400_000 : null;
    return {
      etat: "ok",
      majLe,
      perime: age !== null && age > PEREMPTION_JOURS,
      compteurs: {
        suivies: brutes.length,
        corrigees: n("corrigee"),
        aRevoir: n("a_revoir"),
        validees: n("validee_gsc"),
      },
      aValider,
      aRevoir,
    };
  } catch {
    return { etat: "indisponible" };
  }
}
