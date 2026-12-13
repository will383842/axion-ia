/**
 * « Ma page web » (lot 6) : reprise d'une tâche `chef` perdue (worker redémarré en plein travail, tâche disparue de
 * la file). Une ligne `chef` « en attente » ou « en cours » depuis plus de `CHEF_PERIME_APRES_MIN` minutes, sur une
 * fiche toujours en préparation, est close (« repli », motif `perime`) et remplacée par UNE nouvelle ligne, dans la
 * limite des cycles (`CYCLES_CHEF_MAX`) et du coût déjà dépensé (reportés dans `constats`). Au bout de
 * `REPRISES_PERDUE_MAX` reprises, la fiche passe en console « Bloquée par l'équipe IA » et Will est alerté.
 * Aucun nom ni texte : des identifiants et des codes.
 */
import { prisma } from "@/lib/prisma";
import { CHEF_PERIME_APRES_MIN, CYCLES_CHEF_MAX } from "@/server/equipe/examen/bornes";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { equipeTextesQueue } from "@/server/queue/queues";

import { motifBlocage } from "./blocage";
import { STATUT_EN_PREPARATION } from "./etat-page-web";

export const REPRISES_PERDUE_MAX = 3;

export interface DepsReprise {
  db?: typeof prisma;
  actif?: () => Promise<boolean>;
  queue?: Pick<NonNullable<typeof equipeTextesQueue>, "add"> | null;
  maintenant?: () => Date;
  alerter?: (memberId: string, cause: string) => Promise<unknown>;
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);

export async function reprendreChefsPerimes(deps: DepsReprise = {}): Promise<number> {
  const db = deps.db ?? prisma;
  const actif = deps.actif ?? (() => interrupteurEquipeActif(CLES_EQUIPE.preparationAuto));
  const queue = deps.queue === undefined ? equipeTextesQueue : deps.queue;
  const limite = new Date(
    (deps.maintenant ?? (() => new Date()))().getTime() - CHEF_PERIME_APRES_MIN * 60_000,
  );
  if (!(await actif()) || !queue) return 0;

  const lignes = await db.teamPageAmelioration.findMany({
    where: {
      nature: "chef",
      OR: [
        { etat: "en_cours", commenceLe: { lt: limite } },
        { etat: "en_attente", creeLe: { lt: limite } },
      ],
      member: { status: STATUT_EN_PREPARATION, erasureRequestedAt: null },
    },
    orderBy: { creeLe: "asc" },
    take: 20,
    select: { id: true, memberId: true, etat: true, constats: true, creeLe: true },
  });

  let relancees = 0;
  for (const l of lignes) {
    // Prise conditionnelle : une seule session close la ligne.
    const prise = await db.teamPageAmelioration.updateMany({
      where: { id: l.id, etat: l.etat },
      data: { etat: "repli", motif: "perime", termineLe: new Date() },
    });
    if (prise.count !== 1) continue;
    const c = (typeof l.constats === "object" && l.constats !== null ? l.constats : {}) as Record<
      string,
      unknown
    >;
    const reprises = num(c["reprises"]) + 1;
    if (reprises > REPRISES_PERDUE_MAX) {
      await db.teamMember.updateMany({
        where: { id: l.memberId, status: STATUT_EN_PREPARATION },
        data: { status: "a_valider" },
      });
      await db.teamPageAmelioration.create({
        data: {
          memberId: l.memberId,
          nature: "chef",
          etat: "terminee",
          origineDemande: "reprise_perdue",
          demandeePar: "systeme",
          motif: motifBlocage("cycles"),
          termineLe: new Date(),
        },
      });
      await Promise.resolve(deps.alerter?.(l.memberId, "cycles")).catch(() => undefined);
      continue;
    }
    const evenements = await db.teamMemberEvent.count({
      where: {
        memberId: l.memberId,
        action: "chef_cycle",
        details: { path: ["chef"], equals: l.id },
      },
    });
    const whereCout = { memberId: l.memberId, creeLe: { gte: l.creeLe } };
    const [cout, coutExamens] = await Promise.all([
      db.teamPageAmelioration.aggregate({ where: whereCout, _sum: { coutUsd: true } }),
      db.teamPageExamen.aggregate({ where: whereCout, _sum: { coutUsd: true } }),
    ]);
    const cyclesDejaFaits = Math.min(
      CYCLES_CHEF_MAX,
      Math.floor(num(c["cyclesDejaFaits"])) + Math.max(evenements - 1, 0),
    );
    const coutDejaUsd =
      num(c["coutDejaUsd"]) +
      Number(cout._sum.coutUsd ?? 0) +
      Number(coutExamens._sum.coutUsd ?? 0);
    const nouvelle = await db.teamPageAmelioration.create({
      data: {
        memberId: l.memberId,
        nature: "chef",
        etat: "en_attente",
        origineDemande: "reprise_perdue",
        demandeePar: "systeme",
        constats: {
          depuis: typeof c["depuis"] === "string" ? c["depuis"] : "en_apercu",
          cyclesDejaFaits,
          coutDejaUsd,
          reprises,
          repris: true,
        },
      },
      select: { id: true },
    });
    try {
      await queue.add(
        "chef",
        { tache: "chef", ameliorationId: nouvelle.id },
        { jobId: `equipe-chef-${nouvelle.id}` },
      );
      relancees += 1;
    } catch {
      await db.teamPageAmelioration
        .update({ where: { id: nouvelle.id }, data: { etat: "repli", motif: "file_absente" } })
        .catch(() => undefined);
    }
  }
  return relancees;
}
