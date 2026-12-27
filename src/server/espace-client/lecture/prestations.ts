/**
 * Espace client (ADR 0086, lot L7) : « Mes prestations ». Lit les objets par les clauses du périmètre, puis
 * laisse le module pur les assembler et les revérifier.
 *
 * Le taux de présence d'un inscrit n'est PAS lu : la V1 dit « Formation réalisée », sans chiffre.
 */
import { cache } from "react";

import { prisma } from "@/lib/prisma";
import type { RoleEspaceClient } from "@/server/qualiopi/espace-client/acces-membre";
import {
  contratsCoachingVisiblesPar,
  devisVisiblesPar,
  inscriptionsVisiblesPar,
  missionsVisiblesPar,
  projetsVisiblesPar,
  SELECT_INSCRIPTION,
  sessionsVisiblesPar,
  type PerimetreClient,
} from "@/server/qualiopi/espace-client/perimetre-espace-client";
import {
  assemblerPrestations,
  type PrestationVue,
  type SourcesPrestations,
} from "@/server/qualiopi/espace-client/vue-prestations";

import { lirePerimetre } from "./perimetre";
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

async function lireSources(
  perimetre: PerimetreClient,
): Promise<{ readonly sources: SourcesPrestations; readonly tronque: boolean }> {
  const [devis, sessions, missions, contratsCoaching] = await Promise.all([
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
        inscriptions: enrollments.map((i) => ({ ...i, tauxPresencePct: null })),
      })),
      missions,
      contratsCoaching,
    },
    tronque: [devis, sessions, missions, contratsCoaching].some((l) => l.length > MAX_AFFICHES),
  };
}

const DEVIS_SANS_SUITE = ["refuse", "expire"];

/**
 * PURE. Un projet perdu est un jugement interne ; un devis resté sans suite n'est pas une prestation, ni
 * des exécutions toutes annulées : « en cours » y serait faux. Leurs pièces restent dans les documents.
 */
export function estMontree(p: PrestationVue): boolean {
  if (p.etape === "perdue") return false;
  const executions = [...p.sessions, ...p.missions];
  if (p.contratsCoaching.length > 0 || executions.some((x) => x.statut !== "annulee")) return true;
  return p.devis.some((d) => !DEVIS_SANS_SUITE.includes(d.statut));
}

export const chargerPrestations = cache(
  async (perimetre: PerimetreClient, role: RoleEspaceClient): Promise<MesPrestations> => {
    const { sources, tronque } = await lireSources(perimetre);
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
