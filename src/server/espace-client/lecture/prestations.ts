/**
 * Espace client (ADR 0086, lot L7) : « Mes prestations ». Lit les objets par les clauses du périmètre, puis
 * laisse le module pur les assembler et les revérifier.
 *
 * Le taux de présence d'un inscrit n'est PAS lu : seuls les chiffres figés d'un groupe le sont (lot L8).
 */
import { cache } from "react";

import { prisma } from "@/lib/prisma";
import type { RoleEspaceClient } from "@/server/qualiopi/espace-client/acces-membre";
import {
  contratsCoachingVisiblesPar,
  devisVisiblesPar,
  informationsDe,
  inscriptionsVisiblesPar,
  missionsVisiblesPar,
  projetsVisiblesPar,
  SELECT_INSCRIPTION,
  SELECT_SESSION_A_INFORMER,
  sessionsSansAutreEntreprise,
  sessionsVisiblesPar,
  type PerimetreClient,
} from "@/server/qualiopi/espace-client/perimetre-espace-client";
import { peutVoir } from "@/server/qualiopi/espace-client/pieces-visibles";
import {
  assemblerPrestations,
  type PrestationVue,
  type SourcesPrestations,
} from "@/server/qualiopi/espace-client/vue-prestations";

import { lirePerimetre } from "./perimetre";
import { lireRestitutions } from "./restitutions";
import { MAX_AFFICHES, type LireMesPrestations, type MesPrestations } from "./types";

const PAGE = {
  orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
  take: MAX_AFFICHES + 1,
};
const EXECUTION = {
  id: true,
  numero: true,
  createdAt: true,
  clientId: true,
  devisId: true,
  statut: true,
  dateDebut: true,
  dateFin: true,
} as const;

/** Au-delà, la remplaçante reste une prestation à part : montrée, jamais perdue. */
const REPORTS_MAX = 10;

interface Rattachement {
  readonly devisId: string | null;
  readonly projetId: string | null;
}

/**
 * Le report crée une session sans devis ni projet : elle rejoint ceux de la session qu'elle remplace.
 * Rend le rattachement hérité, par session. S'il n'est pas à cette entreprise, le module pur l'ignore.
 */
async function lireRattachementsHerites(
  sessions: readonly (Rattachement & {
    readonly id: string;
    readonly sessionReporteeId: string | null;
  })[],
): Promise<ReadonlyMap<string, Rattachement>> {
  const herites = new Map<string, Rattachement>();
  const origineDe = (pour: string, s: (typeof sessions)[number]) => {
    if (s.devisId !== null || s.projetId !== null) {
      if (pour !== s.id) herites.set(pour, { devisId: s.devisId, projetId: s.projetId });
      return [];
    }
    return s.sessionReporteeId === null ? [] : [{ pour, id: s.sessionReporteeId }];
  };
  let front = sessions.flatMap((s) => origineDe(s.id, s));
  for (let tour = 0; front.length > 0 && tour < REPORTS_MAX; tour++) {
    const lues = await prisma.trainingSession.findMany({
      where: { id: { in: front.map((f) => f.id) } },
      select: { id: true, devisId: true, projetId: true, sessionReporteeId: true },
    });
    const parId = new Map(lues.map((s) => [s.id, s]));
    front = front.flatMap(({ pour, id }) => {
      const s = parId.get(id);
      return s === undefined ? [] : origineDe(pour, s);
    });
  }
  return herites;
}

async function lireSources(
  perimetre: PerimetreClient,
  role: RoleEspaceClient,
): Promise<{ readonly sources: SourcesPrestations; readonly tronque: boolean }> {
  const [devis, sessionsLues, missions, contratsCoaching] = await Promise.all([
    prisma.devis.findMany({
      where: devisVisiblesPar(perimetre),
      select: {
        id: true,
        numero: true,
        createdAt: true,
        clientId: true,
        statut: true,
        activite: true,
        journeeIa: true,
        livreAt: true,
      },
      ...PAGE,
    }),
    prisma.trainingSession.findMany({
      where: sessionsVisiblesPar(perimetre),
      select: {
        ...EXECUTION,
        interEntreprises: true,
        projetId: true,
        sessionReporteeId: true,
        enrollments: { where: inscriptionsVisiblesPar(perimetre), select: SELECT_INSCRIPTION },
      },
      ...PAGE,
    }),
    prisma.auditMission.findMany({
      where: missionsVisiblesPar(perimetre),
      select: EXECUTION,
      ...PAGE,
    }),
    prisma.coachingContract.findMany({
      where: contratsCoachingVisiblesPar(perimetre),
      select: { id: true, numero: true, createdAt: true, clientId: true },
      ...PAGE,
    }),
  ]);

  // Celles dont la convention peut sortir : la même règle que la liste des pièces.
  const nommables = informationsDe(
    await prisma.trainingSession.findMany({
      where: {
        AND: [
          sessionsSansAutreEntreprise(perimetre),
          { id: { in: sessionsLues.map((s) => s.id) } },
        ],
      },
      select: SELECT_SESSION_A_INFORMER,
    }),
  );

  const herites = await lireRattachementsHerites(sessionsLues);
  const sessions = sessionsLues.map(({ sessionReporteeId: _, ...s }) => ({
    ...s,
    ...herites.get(s.id),
  }));

  // Un rôle qui n'a pas droit aux chiffres n'interroge même pas la table.
  const restitutions = await lireRestitutions(
    perimetre.fiches.map((f) => f.clientId),
    peutVoir(role, "agregats") ? sessions.map((s) => s.id) : [],
  );

  // Les seuls projets lus sont ceux d'un devis ou d'une session visibles : un projet nu reste interne.
  const rattachements = await prisma.projetDevis.findMany({
    where: { devisId: { in: devis.map((d) => d.id) } },
    select: { devisId: true, projetId: true },
  });
  const projetDuDevis = new Map(rattachements.map((r) => [r.devisId, r.projetId]));
  const projetIds = [
    ...projetDuDevis.values(),
    ...sessions.flatMap((s) => (s.projetId === null ? [] : [s.projetId])),
  ];
  const projets = await prisma.projet.findMany({
    where: { AND: [projetsVisiblesPar(perimetre), { id: { in: projetIds } }] },
    select: {
      id: true,
      numero: true,
      createdAt: true,
      clientId: true,
      statut: true,
      activite: true,
      suivi: { select: { type: true } },
    },
  });

  return {
    sources: {
      projets: projets.map(({ suivi, ...p }) => ({ ...p, typeSuivi: suivi?.type ?? null })),
      devis: devis.map((d) => ({ ...d, projetId: projetDuDevis.get(d.id) ?? null })),
      sessions: sessions.map(({ enrollments, ...s }) => ({
        ...s,
        inscriptions: enrollments,
        piecesNominativesFermees: !s.interEntreprises && !nommables.get(s.id)?.tousInformes,
        restitutions: restitutions.get(s.id) ?? [],
      })),
      missions,
      contratsCoaching,
    },
    tronque: [devis, sessions, missions, contratsCoaching].some((l) => l.length > MAX_AFFICHES),
  };
}

const DEVIS_SANS_SUITE = ["refuse", "expire"];
/** N'aura pas lieu à ces dates : la remplaçante d'une session reportée compte, elle, pour elle-même. */
const SANS_EXECUTION = ["annulee", "reportee"];

/**
 * PURE. Un projet perdu est un jugement interne ; un devis resté sans suite n'est pas une prestation, ni
 * des exécutions toutes annulées ou reportées : « en cours » y serait faux. Leurs pièces restent dans les documents.
 */
export function estMontree(p: PrestationVue): boolean {
  if (p.etape === "perdue") return false;
  const executions = [...p.sessions, ...p.missions];
  if (p.contratsCoaching.length > 0) return true;
  if (executions.some((x) => !SANS_EXECUTION.includes(x.statut))) return true;
  return p.devis.some((d) => !DEVIS_SANS_SUITE.includes(d.statut));
}

export const chargerPrestations = cache(
  async (perimetre: PerimetreClient, role: RoleEspaceClient): Promise<MesPrestations> => {
    const { sources, tronque } = await lireSources(perimetre, role);
    // Le tri se fait sur la vue du Responsable : celle d'un autre rôle ne porte pas les devis.
    const montrees = new Set(
      assemblerPrestations(perimetre, "responsable", sources)
        .filter(estMontree)
        .map((p) => p.cle),
    );
    const prestations = assemblerPrestations(perimetre, role, sources).filter((p) =>
      montrees.has(p.cle),
    );
    return {
      prestations: prestations.slice(0, MAX_AFFICHES),
      tronque: tronque || prestations.length > MAX_AFFICHES,
    };
  },
);

export const lireMesPrestations: LireMesPrestations = async (membre) => {
  const perimetre = await lirePerimetre(membre.clientId);
  return perimetre && chargerPrestations(perimetre, membre.role);
};
