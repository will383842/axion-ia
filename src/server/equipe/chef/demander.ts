/**
 * « Ma page web » (lot 5) : demander la préparation d'une page par l'équipe d'agents IA. Pose une ligne `chef`
 * (`team_page_ameliorations`, nature `chef`), fait passer la fiche à `en_preparation`, puis une tâche `chef` sur la
 * file `equipe-textes`. NE PUBLIE JAMAIS : la mise en ligne reste le clic « Valider et publier » de la console.
 *
 * Éteint (`equipe.preparation_auto`) : aucune ligne, aucune écriture, aucune tâche. Codes seulement dans les
 * événements : jamais de nom, d'e-mail ni de texte.
 */
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { equipeTextesQueue } from "@/server/queue/queues";

import { aAccordV3 } from "./accord";
import { STATUT_EN_PREPARATION } from "./etat-page-web";

export type OrigineChef = "preparation_apporteur" | "correction_console";

export type MotifRefusChef =
  | "eteint"
  | "accord_v3_absent"
  | "fiche_absente"
  | "statut_inattendu"
  | "deja_en_cours"
  | "indisponible";

export type ResultatDemandeChef = { ok: true; id: string } | { ok: false; motif: MotifRefusChef };

/** Statuts d'où l'on peut lancer la préparation, selon l'origine. */
const STATUTS_DEPART: Record<OrigineChef, readonly string[]> = {
  preparation_apporteur: ["en_apercu", "brouillon"],
  correction_console: ["a_valider"],
};

const FENETRE_DEJA_EN_COURS_MS = 30 * 60 * 1000;

function isStubDatabase(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") ?? false;
}

export interface DepsDemandeChef {
  db?: typeof prisma;
  actif?: () => Promise<boolean>;
  queue?: Pick<NonNullable<typeof equipeTextesQueue>, "add"> | null;
  maintenant?: () => Date;
}

export async function demanderPreparation(
  e: {
    memberId: string;
    origine: OrigineChef;
    demandePar: "systeme" | (string & {});
    /** Version lue par l'appelant : si fournie, la transition échoue si la fiche a changé depuis. */
    updatedAt?: Date;
  },
  deps: DepsDemandeChef = {},
): Promise<ResultatDemandeChef> {
  if (isStubDatabase()) return { ok: false, motif: "indisponible" };
  const db = deps.db ?? prisma;
  const actif = deps.actif ?? (() => interrupteurEquipeActif(CLES_EQUIPE.preparationAuto));
  const queue = deps.queue === undefined ? equipeTextesQueue : deps.queue;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  try {
    if (!(await actif())) return { ok: false, motif: "eteint" };

    const m = await db.teamMember.findUnique({
      where: { id: e.memberId },
      select: {
        id: true,
        status: true,
        apporteurReseauId: true,
        publicationConsentVersion: true,
        publicationConsentAt: true,
        erasureRequestedAt: true,
      },
    });
    if (!m || m.apporteurReseauId === null || m.erasureRequestedAt) {
      return { ok: false, motif: "fiche_absente" };
    }
    // Consentement v3 OBLIGATOIRE avant toute préparation : lu en base, jamais dans un formulaire.
    if (!aAccordV3(m)) return { ok: false, motif: "accord_v3_absent" };

    // Double clic, double tâche : une préparation déjà posée depuis peu bloque la suivante.
    const recente = await db.teamPageAmelioration.findFirst({
      where: {
        memberId: m.id,
        nature: "chef",
        etat: { in: ["en_attente", "en_cours"] },
        creeLe: { gte: new Date(maintenant.getTime() - FENETRE_DEJA_EN_COURS_MS) },
      },
      select: { id: true },
    });
    if (recente) return { ok: false, motif: "deja_en_cours" };
    if (!STATUTS_DEPART[e.origine].includes(m.status))
      return { ok: false, motif: "statut_inattendu" };

    const depuis = m.status;
    const id = await db.$transaction(async (tx) => {
      // La fiche ne change que si elle a encore le statut lu : un second appel concurrent ne passe pas.
      const r = await tx.teamMember.updateMany({
        where: {
          id: m.id,
          status: depuis,
          erasureRequestedAt: null,
          ...(e.updatedAt ? { updatedAt: e.updatedAt } : {}),
        },
        data: { status: STATUT_EN_PREPARATION },
      });
      if (r.count !== 1) return null;
      const ligne = await tx.teamPageAmelioration.create({
        data: {
          memberId: m.id,
          nature: "chef",
          etat: "en_attente",
          origineDemande: e.origine,
          demandeePar: e.demandePar.slice(0, 64),
          constats: { depuis },
        },
        select: { id: true },
      });
      await tx.teamMemberEvent.create({
        data: {
          memberId: m.id,
          action: "preparation_demandee",
          actor: e.demandePar.slice(0, 64),
          details: { origine: e.origine, depuis, chef: ligne.id },
        },
      });
      return ligne.id;
    });
    if (id === null) return { ok: false, motif: "statut_inattendu" };

    const retablir = async () => {
      try {
        await db.teamPageAmelioration.update({
          where: { id },
          data: { etat: "repli", motif: "file_absente", termineLe: new Date() },
        });
        await db.teamMember.updateMany({
          where: { id: m.id, status: STATUT_EN_PREPARATION },
          data: { status: depuis },
        });
      } catch {
        // la ligne reste « en_attente » : la fenêtre de 30 minutes la libère
      }
    };
    if (!queue) {
      await retablir();
      return { ok: false, motif: "indisponible" };
    }
    try {
      await queue.add(
        "chef",
        { tache: "chef", ameliorationId: id },
        { jobId: `equipe-chef-${id}` },
      );
    } catch {
      await retablir();
      return { ok: false, motif: "indisponible" };
    }
    return { ok: true, id };
  } catch {
    return { ok: false, motif: "indisponible" };
  }
}
