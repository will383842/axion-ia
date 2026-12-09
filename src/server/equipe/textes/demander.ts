/**
 * Demander l'amélioration des textes d'une page (RED-1c). Module neutre : il ne fait que poser une ligne
 * `team_page_ameliorations` puis une tâche sur la file `equipe-textes` ; la lecture et l'écriture des textes
 * sont dans TXT-1 (`lecture.ts`, `ecrire.ts`). Ne lève jamais : l'envoi des réponses ne doit pas en dépendre.
 */
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { equipeTextesQueue } from "@/server/queue/queues";

/** Une demande en attente ou en cours depuis moins de 15 minutes bloque la suivante (double clic). */
const FENETRE_DEJA_EN_COURS_MS = 15 * 60 * 1000;

export type OrigineDemande =
  "envoi_reponses" | "redemande_ma_page" | "console_relancer" | "console_ameliorer_encore";

export type EtatAmelioration =
  "aucune" | "en_attente" | "en_cours" | "terminee" | "terminee_partielle" | "repli" | "eteinte";

export type ResultatDemandeAmelioration =
  | { ok: true; id: string }
  | { ok: false; motif: "eteint" | "deja_en_cours" | "limite" | "indisponible" };

function isStubDatabase(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") ?? false;
}

function estTableAbsente(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2021";
}

export async function demanderAmelioration(e: {
  memberId: string;
  origine: OrigineDemande;
  demandePar: "personne" | (string & {});
}): Promise<ResultatDemandeAmelioration> {
  if (isStubDatabase()) return { ok: false, motif: "indisponible" };
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.redactionAuto))) {
      return { ok: false, motif: "eteint" };
    }
    const recente = await prisma.teamPageAmelioration.findFirst({
      where: {
        memberId: e.memberId,
        nature: "amelioration",
        etat: { in: ["en_attente", "en_cours"] },
        creeLe: { gte: new Date(Date.now() - FENETRE_DEJA_EN_COURS_MS) },
      },
      select: { id: true },
    });
    if (recente) return { ok: false, motif: "deja_en_cours" };

    const ligne = await prisma.teamPageAmelioration.create({
      data: {
        memberId: e.memberId,
        nature: "amelioration",
        etat: "en_attente",
        origineDemande: e.origine,
        demandeePar: e.demandePar.slice(0, 64),
      },
      select: { id: true },
    });
    const passerEnRepli = () =>
      prisma.teamPageAmelioration.update({
        where: { id: ligne.id },
        data: { etat: "repli", motif: "file_absente", termineLe: new Date() },
      });
    if (!equipeTextesQueue) {
      await passerEnRepli();
      return { ok: true, id: ligne.id };
    }
    try {
      await equipeTextesQueue.add(
        "ameliorer",
        { tache: "ameliorer", ameliorationId: ligne.id },
        { jobId: `equipe-textes-${ligne.id}` },
      );
    } catch {
      try {
        await passerEnRepli();
      } catch {
        // la demande reste enregistrée : l'aperçu montrera l'origine
      }
    }
    return { ok: true, id: ligne.id };
  } catch {
    return { ok: false, motif: "indisponible" };
  }
}

export type OrigineSimilarite = "console_texte" | "apercu_valide";

/**
 * [DUP-1b] Demander le calcul de ressemblance d'une page avec les autres (`equipe.anti_doublon`). Ne lève jamais :
 * l'enregistrement d'un texte ou le clic « C'est bon pour moi » ne doit pas en dépendre. Une demande déjà en attente
 * suffit (le calcul lit les textes au moment où il tourne).
 */
export async function demanderSimilarite(
  memberId: string,
  origine: OrigineSimilarite,
): Promise<ResultatDemandeAmelioration> {
  if (isStubDatabase()) return { ok: false, motif: "indisponible" };
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.antiDoublon))) {
      return { ok: false, motif: "eteint" };
    }
    const enAttente = await prisma.teamPageAmelioration.findFirst({
      where: { memberId, nature: "similarite", etat: "en_attente" },
      select: { id: true },
    });
    if (enAttente) return { ok: false, motif: "deja_en_cours" };

    const ligne = await prisma.teamPageAmelioration.create({
      data: {
        memberId,
        nature: "similarite",
        etat: "en_attente",
        origineDemande: origine,
        demandeePar: "systeme",
      },
      select: { id: true },
    });
    const passerEnRepli = () =>
      prisma.teamPageAmelioration.update({
        where: { id: ligne.id },
        data: { etat: "repli", motif: "file_absente", termineLe: new Date() },
      });
    if (!equipeTextesQueue) {
      await passerEnRepli();
      return { ok: true, id: ligne.id };
    }
    try {
      await equipeTextesQueue.add(
        "similarite",
        { tache: "similarite", ameliorationId: ligne.id },
        { jobId: `equipe-textes-${ligne.id}` },
      );
    } catch {
      try {
        await passerEnRepli();
      } catch {
        // la demande reste enregistrée
      }
    }
    return { ok: true, id: ligne.id };
  } catch {
    return { ok: false, motif: "indisponible" };
  }
}

export async function lireEtatAmelioration(memberId: string): Promise<{
  etat: EtatAmelioration;
  motif: string | null;
  demandeLe: Date | null;
  /** Fin de la dernière mise en forme (absente tant qu'elle n'est pas terminée). */
  termineLe?: Date | null;
  /** Sections gardées telles qu'écrites (refusées par les contrôles). */
  sectionsGardees?: number;
}> {
  const aucune = { etat: "aucune" as const, motif: null, demandeLe: null };
  if (isStubDatabase()) return aucune;
  try {
    const l = await prisma.teamPageAmelioration.findFirst({
      where: { memberId, nature: "amelioration" },
      orderBy: { creeLe: "desc" },
      select: { etat: true, motif: true, creeLe: true, termineLe: true, constats: true },
    });
    if (!l) return aucune;
    const constats =
      l.constats !== null && typeof l.constats === "object" && !Array.isArray(l.constats)
        ? Object.keys(l.constats).length
        : 0;
    return {
      etat: l.etat as EtatAmelioration,
      motif: l.motif,
      demandeLe: l.creeLe,
      termineLe: l.termineLe,
      sectionsGardees: constats,
    };
  } catch (e) {
    if (estTableAbsente(e)) return aucune;
    throw e;
  }
}
