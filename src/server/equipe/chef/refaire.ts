/**
 * « Ma page web » (lot 6) : un nouveau cycle du chef = une reprise ciblée des sections que l'examen a refusées
 * (`reprendreSections`, déjà existant : rédaction avec les codes de l'examen en consigne, contrôles déterministes,
 * contrôle de fidélité). Pendant la préparation (`en_preparation`) la page n'est pas publique : comme la première
 * rédaction, les textes repris deviennent « en vigueur » pour que l'examen suivant les lise ; la mise en ligne reste
 * le clic de Will. Aucun texte dans les journaux ni dans les retours : des codes et des nombres.
 */
import { getVilleCore } from "@/content/villes/core";
import { prisma } from "@/lib/prisma";
import { appelerModele } from "@/server/content-gen/pages-collaborateurs/appel-modele";
import { type FicheConsigne, type Genre } from "@/server/content-gen/pages-collaborateurs/consigne";
import {
  codeRepriseDe,
  type CodeReprise,
  type PlanReprise,
} from "@/server/content-gen/pages-collaborateurs/examen/codes";
import { reprendreSections } from "@/server/content-gen/pages-collaborateurs/examen/reprendre";
import { blocRessemblance } from "@/server/content-gen/pages-collaborateurs/examen/consignes";
import { construireDossierPage } from "@/server/equipe/examen/dossier";
import { CODES_PAR_SECTION_MAX, SECTIONS_PAR_REPRISE_MAX } from "@/server/equipe/examen/bornes";
import { lireTextesEnVigueur } from "@/server/equipe/textes/lecture";

export interface ResultatRefaire {
  /** Nombre de sections dont le texte a changé et a été retenu. */
  readonly retenues: number;
  readonly plafond: "plafond_page" | "plafond_mois" | null;
  /** Dollars dépensés par ce cycle (déjà enregistrés par la reprise). */
  readonly coutUsd: number;
}

/** Pur : le plan de reprise lu dans les raisons d'un examen (`[{ section, code, gravite }]`), majeurs d'abord. */
export function planDepuisRaisons(raisons: unknown): PlanReprise {
  if (!Array.isArray(raisons)) return [];
  const parSection = new Map<string, { rang: number; codes: CodeReprise[] }>();
  for (const r of raisons) {
    if (typeof r !== "object" || r === null) continue;
    const { section, code, gravite } = r as {
      section?: unknown;
      code?: unknown;
      gravite?: unknown;
    };
    if (typeof section !== "string" || section === "page" || typeof code !== "string") continue;
    const reprise = codeRepriseDe(code);
    if (!reprise) continue;
    const e = parSection.get(section) ?? { rang: 1, codes: [] };
    if (gravite === "majeur") e.rang = 0;
    if (!e.codes.includes(reprise) && e.codes.length < CODES_PAR_SECTION_MAX) e.codes.push(reprise);
    parSection.set(section, e);
  }
  return [...parSection.entries()]
    .sort((a, b) => a[1].rang - b[1].rang)
    .slice(0, SECTIONS_PAR_REPRISE_MAX)
    .map(([section, v]) => ({ section, codes: v.codes }));
}

function objet(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

export async function refaireSections(
  e: { memberId: string; examenId: string; ameliorationId: string },
  db: typeof prisma = prisma,
): Promise<ResultatRefaire> {
  const examen = await db.teamPageExamen.findUnique({
    where: { id: e.examenId },
    select: { raisons: true },
  });
  const plan = planDepuisRaisons(examen?.raisons);
  if (plan.length === 0) return { retenues: 0, plafond: null, coutUsd: 0 };
  return reprendreEtRetenir(e, plan, undefined, db);
}

/**
 * Lot 9 : reprise ciblée des sections trop proches d'une autre page publiée. Seule la fiche `memberId` est réécrite :
 * la page voisine (déjà publiée) n'est ni lue en texte, ni envoyée au modèle, ni modifiée.
 */
export async function refaireRessemblance(
  e: {
    memberId: string;
    examenId: string;
    ameliorationId: string;
    /** Section → expressions de NOTRE texte qu'on retrouve chez le voisin. */
    expressions: Readonly<Record<string, readonly string[]>>;
  },
  db: typeof prisma = prisma,
): Promise<ResultatRefaire> {
  const sections = Object.keys(e.expressions).slice(0, SECTIONS_PAR_REPRISE_MAX);
  if (sections.length === 0) return { retenues: 0, plafond: null, coutUsd: 0 };
  const plan: PlanReprise = sections.map((section) => ({ section, codes: [] }));
  const bloc = blocRessemblance(
    Object.fromEntries(sections.map((s) => [s, e.expressions[s] ?? []])),
  );
  return reprendreEtRetenir(e, plan, bloc, db);
}

async function reprendreEtRetenir(
  e: { memberId: string; examenId: string; ameliorationId: string },
  plan: PlanReprise,
  blocSupplementaire: string | undefined,
  db: typeof prisma,
): Promise<ResultatRefaire> {
  const m = await db.teamMember.findUnique({
    where: { id: e.memberId },
    select: {
      citySlug: true,
      departmentCode: true,
      afficherVille: true,
      categoryAnswers: true,
    },
  });
  const dossierRes = await construireDossierPage(e.memberId, db);
  if (!m || !dossierRes) return { retenues: 0, plafond: null, coutUsd: 0 };
  const genre: Genre =
    objet(objet(m.categoryAnswers)["commun"])["presenteeComme"] === "collaboratrice"
      ? "collaboratrice"
      : "collaborateur";
  const nomVille = m.citySlug ? (getVilleCore(m.citySlug)?.nameFr ?? null) : null;
  const ville = m.afficherVille ? nomVille : null;
  const fiche: FicheConsigne = {
    genre,
    ville,
    departementCode: m.departmentCode ?? "",
    afficherVille: m.afficherVille,
  };
  const enVigueur = await lireTextesEnVigueur(e.memberId, db);
  const sectionsDeWill = new Set(
    Object.entries(enVigueur)
      .filter(([, t]) => t.version === "will")
      .map(([id]) => id),
  );
  const nomsDeSecteur: Record<string, string> = {};
  dossierRes.dossier.secteurs.forEach((nom, i) => (nomsDeSecteur[String(i + 1)] = nom));

  const r = await reprendreSections({
    db,
    appelerModele,
    examenId: e.examenId,
    memberId: e.memberId,
    ameliorationId: e.ameliorationId,
    plan,
    textes: dossierRes.dossier.sections,
    sectionsDeWill,
    fiche,
    villePropre: ville,
    nomsDeSecteur,
    ...(blocSupplementaire ? { blocSupplementaire } : {}),
  });
  if (r.propositions.length > 0) {
    // La page n'est pas publique : les textes repris deviennent ceux que l'examen suivant lit.
    await db.teamMemberTexte.updateMany({
      where: { id: { in: [...r.propositions] }, memberId: e.memberId, statut: "proposition" },
      data: { statut: "en_vigueur" },
    });
  }
  return { retenues: Object.keys(r.retenues).length, plafond: r.plafond, coutUsd: r.coutUsd };
}
