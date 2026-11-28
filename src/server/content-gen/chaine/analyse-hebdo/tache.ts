/**
 * Tâche « analyse hebdomadaire » (C15, conception § 7.3). Entrées-sorties ISOLÉES ici :
 * lectures agrégées en base, un appel à l'analyste (injecté), écriture des propositions.
 *
 * Idempotence : une semaine déjà analysée n'est jamais réanalysée (les propositions existent).
 * Aucun appel modèle sur une semaine sans matière : « rien à analyser » vaut mieux qu'une dépense.
 * Rien ne s'applique ici : les propositions naissent `a_relire` (conception § 7.4).
 */

import type { Prisma, PrismaClient } from "../../../../../prisma/generated/client";
import type { AppelAnalyste } from "./analyste";
import { demanderPropositions } from "./analyste";
import { bornesSemaine, construireDossier, type CoutSemaine, type StatutJob } from "./dossier";
import { cleSemaine, lundiDe } from "./semaine";
import type { PropositionValide } from "./propositions";

export type PrismaAnalyse = Pick<
  PrismaClient,
  | "contenuBesoin"
  | "contenuBrief"
  | "contenuRefus"
  | "costLedger"
  | "contentGenJob"
  | "contenuResultat"
  | "contentTemplate"
  | "contenuProposition"
>;

export interface DepsAnalyseHebdo {
  readonly prisma: PrismaAnalyse;
  readonly appel: AppelAnalyste;
  readonly maintenant?: () => Date;
}

export type IssueAnalyseHebdo =
  | { readonly issue: "deja_faite"; readonly semaine: string }
  | { readonly issue: "vide"; readonly semaine: string }
  | {
      readonly issue: "propositions_invalides";
      readonly semaine: string;
      readonly raison: string;
      readonly coutUsd: number;
    }
  | {
      readonly issue: "fait";
      readonly semaine: string;
      readonly propositions: number;
      readonly coutUsd: number;
    };

const JOUR_MS = 86_400_000;
/** Fenêtre des mesures mûres relues chaque semaine : J90 + marge. */
const FENETRE_RESULTATS_JOURS = 120;
const MAX_GABARITS = 20;

function parStatut(rows: ReadonlyArray<{ readonly statut: string }>): Record<string, number> {
  const compte: Record<string, number> = {};
  for (const r of rows) compte[r.statut] = (compte[r.statut] ?? 0) + 1;
  return compte;
}

function statutJob(status: string): StatutJob {
  if (status === "published") return "publie";
  if (status === "failed" || status === "cancelled") return "abandonne";
  return "autre";
}

function detailsSontInsuffisants(details: unknown): boolean {
  return (
    typeof details === "object" &&
    details !== null &&
    !Array.isArray(details) &&
    (details as Record<string, unknown>)["donneesInsuffisantes"] === true
  );
}

function ligneProposition(
  p: PropositionValide,
  semaine: Date,
  rang: number,
): Prisma.ContenuPropositionCreateInput {
  return {
    id: `chaine-prop-${cleSemaine(semaine)}-${rang + 1}`,
    semaine,
    type: p.type,
    role: p.role,
    constat: p.constat,
    hypothese: p.hypothese,
    changement: p.changement,
    effetAttendu: p.effetAttendu,
    risque: p.risque,
    critereEvaluation: p.critereEvaluation,
    statut: "a_relire",
    ...(p.type === "prompt" && p.gabaritSlug
      ? { resultatMesure: { gabaritSlug: p.gabaritSlug } as Prisma.InputJsonValue }
      : {}),
  };
}

export async function tacheAnalyseHebdo(deps: DepsAnalyseHebdo): Promise<IssueAnalyseHebdo> {
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  // La tâche tourne le lundi matin : elle analyse la semaine ÉCOULÉE, du lundi précédent au
  // lundi courant exclu. Analyser `lundiDe(maintenant)` viserait la semaine qui commence, vide.
  const lundiCourant = lundiDe(maintenant);
  const lundi = new Date(lundiCourant.getTime() - 7 * JOUR_MS);
  const semaine = cleSemaine(lundi);
  const { debut, finExclue } = bornesSemaine(lundi);

  const deja = await deps.prisma.contenuProposition.count({ where: { semaine: lundi } });
  if (deja > 0) return { issue: "deja_faite", semaine };

  const depuisResultats = new Date(maintenant.getTime() - FENETRE_RESULTATS_JOURS * JOUR_MS);
  const [besoins, briefs, refus, couts, resultats, gabarits] = await Promise.all([
    deps.prisma.contenuBesoin.findMany({
      where: { createdAt: { gte: debut, lt: finExclue } },
      select: { statut: true },
    }),
    deps.prisma.contenuBrief.findMany({
      where: { createdAt: { gte: debut, lt: finExclue } },
      select: { statut: true },
    }),
    deps.prisma.contenuRefus.findMany({
      where: { createdAt: { gte: debut, lt: finExclue } },
      select: { role: true, code: true },
    }),
    deps.prisma.costLedger.findMany({
      where: { timestamp: { gte: debut, lt: finExclue }, role: { not: null } },
      select: { jobId: true, role: true, costUsd: true },
    }),
    deps.prisma.contenuResultat.findMany({
      where: {
        echeance: { in: ["j28", "j90"] },
        mesureLe: { gte: depuisResultats },
      },
      select: { echeance: true, affichages: true, clics: true, position: true, details: true },
    }),
    deps.prisma.contentTemplate.findMany({
      where: { isActive: true },
      select: { slug: true, contentType: true, systemPrompt: true },
      orderBy: { slug: "asc" },
      take: MAX_GABARITS,
    }),
  ]);

  const matiere = besoins.length + briefs.length + refus.length + couts.length + resultats.length;
  if (matiere === 0) return { issue: "vide", semaine };

  const idsJobs = [...new Set(couts.flatMap((c) => (c.jobId ? [c.jobId] : [])))];
  const statuts = new Map<string, string>();
  if (idsJobs.length > 0) {
    const jobs = await deps.prisma.contentGenJob.findMany({
      where: { id: { in: idsJobs } },
      select: { id: true, status: true },
    });
    for (const j of jobs) statuts.set(j.id, j.status);
  }
  const lignesCouts: CoutSemaine[] = couts.map((c) => ({
    jobId: c.jobId,
    role: c.role,
    costUsd: Number(c.costUsd),
    statutJob: c.jobId && statuts.has(c.jobId) ? statutJob(statuts.get(c.jobId)!) : null,
  }));

  const dossier = construireDossier({
    semaine: lundi,
    besoins: parStatut(besoins),
    briefs: parStatut(briefs),
    refus: refus.map((r) => ({ role: r.role, code: r.code })),
    couts: lignesCouts,
    resultats: resultats.map((r) => ({
      echeance: r.echeance,
      affichages: r.affichages,
      clics: r.clics,
      position: r.position,
      donneesInsuffisantes: detailsSontInsuffisants(r.details),
    })),
    gabarits: gabarits.map((g) => ({
      slug: g.slug,
      contentType: g.contentType,
      systemPrompt: g.systemPrompt,
    })),
  });

  const analyse = await demanderPropositions(dossier, deps.appel);
  if (!analyse.ok) {
    return {
      issue: "propositions_invalides",
      semaine,
      raison: analyse.raison,
      coutUsd: analyse.coutUsd,
    };
  }

  // Un seul lot : `createMany` est atomique. Un lot partiel ne peut donc jamais être écrit puis
  // classé « déjà fait » au passage suivant. Deux passages simultanés écrivent les mêmes
  // identifiants déterministes : le second échoue en P2002 et la semaine est déjà faite.
  const lignes = analyse.propositions.map((proposition, rang) =>
    ligneProposition(proposition, lundi, rang),
  );
  if (lignes.length > 0) {
    try {
      await deps.prisma.contenuProposition.createMany({ data: lignes });
    } catch (err) {
      if ((err as { code?: unknown }).code === "P2002") {
        return { issue: "deja_faite", semaine };
      }
      throw err;
    }
  }

  return { issue: "fait", semaine, propositions: lignes.length, coutUsd: analyse.coutUsd };
}
