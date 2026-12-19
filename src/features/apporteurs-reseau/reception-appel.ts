/**
 * Réseau d'apporteurs — la RÉCEPTION de la demande d'où est née une présentation (régime `appel_v4`).
 *
 * Une présentation « née d'un contact déclaré à temps » est celle que le geste « contact » a créée pour une demande
 * `appel_v4`, avant l'heure limite (même règle que `presentationNeeDeLAppel`, `examen-appel.ts`) :
 *   · la demande est de régime `appel_v4`, porte cette présentation et le même apporteur ;
 *   · sa ligne de contact (`appelContactId`) est une ligne « contact » qui n'est pas `non_retenue`
 *     (un contact tardif ne laisse qu'une ligne `non_retenue` et ne crée aucune présentation) ;
 *   · la présentation a été reçue à la date de déclaration de cette ligne ;
 *   · aucune affectation forcée ne la porte.
 * Pour CETTE présentation seulement, l'intervalle qui compte part de la réception de la demande (`creeAt`), pas de
 * la déclaration. Toute autre présentation : aucune date, comportement inchangé.
 *
 * Lecture seule, jamais d'écriture. Sans `server-only` : lue aussi par le worker. Table absente (fenêtre app/worker)
 * ou date illisible : aucune date (échec fermé : l'intervalle n'est jamais élargi par doute).
 */
import { prisma } from "@/lib/prisma";

import { REGIME_APPEL_V4 } from "./option-appel";

const NATURE_CONTACT = "contact";
const CONTROLE_NON_RETENUE = "non_retenue";

/** Un client (global ou transaction) : les quatre délégués lus. Un délégué absent = aucune date. */
export type DbReceptionAppel = {
  teamMemberDemande?: Pick<typeof prisma.teamMemberDemande, "findMany">;
  teamMemberDemandeAppel?: Pick<typeof prisma.teamMemberDemandeAppel, "findMany">;
  presentationEntreprise?: Pick<typeof prisma.presentationEntreprise, "findMany">;
  apporteurAffectationForcee?: Pick<typeof prisma.apporteurAffectationForcee, "findMany">;
};

function tableAbsente(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

const dateLisible = (d: unknown): d is Date => d instanceof Date && Number.isFinite(d.getTime());

/** Les éléments lus, jugés sans base : la date de réception, ou `null`. Exporté pour les tests. */
export function receptionSiNeeDuContact(e: {
  presentation: { apporteurId: string; recueAt: Date };
  demande: {
    id: string;
    regime: string | null;
    apporteurId: string | null;
    appelContactId: string | null;
    creeAt: Date;
  };
  ligne: {
    id: string;
    demandeId: string;
    nature: string;
    controle: string;
    declareAt: Date;
  } | null;
  forcee: boolean;
}): Date | null {
  const { presentation: p, demande: d, ligne: l } = e;
  if (e.forcee || d.regime !== REGIME_APPEL_V4 || !d.appelContactId) return null;
  if (d.apporteurId !== p.apporteurId) return null;
  if (!l || l.id !== d.appelContactId || l.demandeId !== d.id) return null;
  if (l.nature !== NATURE_CONTACT || l.controle === CONTROLE_NON_RETENUE) return null;
  if (!dateLisible(l.declareAt) || !dateLisible(p.recueAt) || !dateLisible(d.creeAt)) return null;
  if (p.recueAt.getTime() !== l.declareAt.getTime()) return null;
  // La réception précède toujours la déclaration ; sinon la donnée est incohérente : aucune date.
  if (!(d.creeAt.getTime() <= p.recueAt.getTime())) return null;
  return d.creeAt;
}

/**
 * Pour une liste de présentations : la date de réception de la demande `appel_v4` d'où chacune est née d'un contact
 * déclaré à temps. Les autres n'apparaissent pas dans la carte.
 */
export async function lireReceptionsAppel(
  presentationIds: readonly string[],
  db: DbReceptionAppel = prisma,
): Promise<Map<string, Date>> {
  const sortie = new Map<string, Date>();
  const ids = [...new Set(presentationIds)];
  if (ids.length === 0) return sortie;
  if (
    !db.teamMemberDemande ||
    !db.teamMemberDemandeAppel ||
    !db.presentationEntreprise ||
    !db.apporteurAffectationForcee
  )
    return sortie;
  try {
    const demandes = await db.teamMemberDemande.findMany({
      where: {
        presentationId: { in: ids },
        regime: REGIME_APPEL_V4,
        appelContactId: { not: null },
      },
      select: {
        id: true,
        presentationId: true,
        regime: true,
        apporteurId: true,
        appelContactId: true,
        creeAt: true,
      },
    });
    if (demandes.length === 0) return sortie;
    const avecPresentation = demandes.filter((d) => d.presentationId);
    const pids = [...new Set(avecPresentation.map((d) => d.presentationId as string))];
    const [lignes, presentations, forcees] = await Promise.all([
      db.teamMemberDemandeAppel.findMany({
        where: { id: { in: avecPresentation.map((d) => d.appelContactId as string) } },
        select: { id: true, demandeId: true, nature: true, controle: true, declareAt: true },
      }),
      db.presentationEntreprise.findMany({
        where: { id: { in: pids } },
        select: { id: true, apporteurId: true, recueAt: true },
      }),
      db.apporteurAffectationForcee.findMany({
        where: { presentationId: { in: pids } },
        select: { presentationId: true },
      }),
    ]);
    const ligneDe = new Map(lignes.map((l) => [l.id, l]));
    const presentationDe = new Map(presentations.map((p) => [p.id, p]));
    const forcee = new Set(forcees.map((f) => f.presentationId));
    // Plusieurs demandes sur une même présentation : aucune date (on ne choisit pas entre elles).
    const compte = new Map<string, number>();
    for (const d of avecPresentation)
      compte.set(d.presentationId as string, (compte.get(d.presentationId as string) ?? 0) + 1);
    for (const d of avecPresentation) {
      const pid = d.presentationId as string;
      const p = presentationDe.get(pid);
      if (!p || compte.get(pid) !== 1) continue;
      const date = receptionSiNeeDuContact({
        presentation: p,
        demande: d,
        ligne: ligneDe.get(d.appelContactId as string) ?? null,
        forcee: forcee.has(pid),
      });
      if (date) sortie.set(pid, date);
    }
    return sortie;
  } catch (e) {
    if (tableAbsente(e)) return new Map();
    throw e;
  }
}

/** La date de réception pour UNE présentation (`null` : présentation non concernée). */
export async function lireReceptionAppel(
  presentationId: string,
  db: DbReceptionAppel = prisma,
): Promise<Date | null> {
  return (await lireReceptionsAppel([presentationId], db)).get(presentationId) ?? null;
}
