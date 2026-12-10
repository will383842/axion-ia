/**
 * « Ma page web » (lot 5) : le chef de l'équipe d'agents IA. Tâche `chef` de la file `equipe-textes`.
 *
 * Il enchaîne ce qui existe — rédaction (`executerAmelioration`), ressemblance (`executerSimilarite`), examen
 * (`executerExamen`) — puis S'ARRÊTE : si l'examen rend « prête » SANS aucun constat majeur (le contrôle de fidélité
 * du lot 10 en est un), la fiche passe de `en_preparation` à `a_valider` (état « validation_axion ») et Will est
 * alerté. Il ne publie JAMAIS : ce module n'importe pas `publier.ts`, la mise en ligne reste le clic
 * « Valider et publier » d'un administrateur. Un seul passage ; « refaire » et l'alerte d'échec complète : lot 6.
 *
 * Idempotent : la ligne `chef` est prise une seule fois (`en_attente` → `en_cours`) ; rejouer la tâche ne refait ni la
 * rédaction ni l'examen. Aucun nom, e-mail ni texte dans les journaux, événements et motifs : des codes.
 */
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { aAccordV3 } from "./accord";
import { STATUT_EN_PREPARATION } from "./etat-page-web";

export type IssueChef = "ignoree" | "eteinte" | "prete" | "non_prete" | "non_rendu";

export interface DepsChef {
  db: typeof prisma;
  interrupteurActif: () => Promise<boolean>;
  examenActif: () => Promise<boolean>;
  antiDoublonActif: () => Promise<boolean>;
  ameliorer: (ameliorationId: string) => Promise<unknown>;
  similarite: (ameliorationId: string) => Promise<unknown>;
  examiner: (examenId: string) => Promise<unknown>;
  alerterPrete: (memberId: string) => Promise<unknown>;
  alerterBloquee: (memberId: string, motif: string) => Promise<unknown>;
}

const defaut = (): DepsChef => ({
  db: prisma,
  interrupteurActif: () => interrupteurEquipeActif(CLES_EQUIPE.preparationAuto),
  examenActif: () => interrupteurEquipeActif(CLES_EQUIPE.examenPages),
  antiDoublonActif: () => interrupteurEquipeActif(CLES_EQUIPE.antiDoublon),
  ameliorer: async (id) =>
    (await import("@/server/content-gen/pages-collaborateurs/ameliorer")).executerAmelioration(id),
  similarite: async (id) =>
    (await import("@/server/content-gen/pages-collaborateurs/similarite")).executerSimilarite(id),
  examiner: async (id) =>
    (await import("@/server/content-gen/pages-collaborateurs/examen/examiner")).executerExamen(id),
  alerterPrete: async (id) =>
    (await import("@/features/apporteurs-reseau/alerte-telegram")).alerterPageWebPrete(id),
  alerterBloquee: async (id, motif) =>
    (await import("@/features/apporteurs-reseau/alerte-telegram")).alerterPageWebBloquee(id, motif),
});

/**
 * Pur : peut-on montrer la page à Will comme « prête » ? Il faut un examen terminé, au verdict « prête », sans
 * AUCUNE raison de gravité « majeur » (contrôle de fidélité du lot 10 compris : un fait inventé est un code majeur).
 */
export function peutPasserEnValidation(examen: {
  etat: string;
  verdict: string | null;
  raisons: unknown;
}): boolean {
  if (examen.etat !== "termine" || examen.verdict !== "prete") return false;
  if (Array.isArray(examen.raisons)) {
    for (const r of examen.raisons) {
      if (
        typeof r === "object" &&
        r !== null &&
        (r as { gravite?: unknown }).gravite === "majeur"
      ) {
        return false;
      }
    }
  }
  return true;
}

function depuisDe(constats: unknown): string {
  if (typeof constats === "object" && constats !== null) {
    const d = (constats as { depuis?: unknown }).depuis;
    if (typeof d === "string" && /^[a-z_]{1,20}$/.test(d)) return d;
  }
  return "en_apercu";
}

export async function executerChef(chefId: string, deps: DepsChef = defaut()): Promise<IssueChef> {
  const { db } = deps;

  // 1. idempotence : seule une ligne `chef` « en_attente » est prise, une fois.
  const ligne = await db.teamPageAmelioration.findUnique({
    where: { id: chefId },
    select: { id: true, memberId: true, nature: true, etat: true, constats: true },
  });
  if (!ligne || ligne.nature !== "chef" || ligne.etat !== "en_attente") return "ignoree";
  const memberId = ligne.memberId;

  // 2. interrupteur : éteint ⇒ rien lu, rien appelé ; la fiche retrouve son statut d'avant.
  if (!(await deps.interrupteurActif())) {
    await db.teamPageAmelioration.updateMany({
      where: { id: chefId, etat: "en_attente" },
      data: { etat: "eteinte", termineLe: new Date() },
    });
    await db.teamMember.updateMany({
      where: { id: memberId, status: STATUT_EN_PREPARATION },
      data: { status: depuisDe(ligne.constats) },
    });
    return "eteinte";
  }

  // 3. prise conditionnelle
  const prise = await db.teamPageAmelioration.updateMany({
    where: { id: chefId, etat: "en_attente" },
    data: { etat: "en_cours", commenceLe: new Date() },
  });
  if (prise.count !== 1) return "ignoree";

  const terminer = async (
    issue: IssueChef,
    motif: string,
    etat: "terminee" | "repli",
  ): Promise<IssueChef> => {
    await db.teamPageAmelioration.update({
      where: { id: chefId },
      data: { etat, motif: motif.slice(0, 40), termineLe: new Date() },
    });
    if (issue !== "prete") {
      // Échec connu : la fiche retrouve son statut d'avant (garde conditionnelle : sans effet si elle a bougé).
      await db.teamMember
        .updateMany({
          where: { id: memberId, status: STATUT_EN_PREPARATION },
          data: { status: depuisDe(ligne.constats) },
        })
        .catch(() => undefined);
      // Silence interdit : Will apprend qu'une page n'a pas pu être préparée (codes seulement).
      await Promise.resolve(deps.alerterBloquee(memberId, motif)).catch(() => undefined);
    }
    return issue;
  };

  try {
    // 4. la fiche : statut, accord v3 (lu en base), pas d'effacement.
    const m = await db.teamMember.findUnique({
      where: { id: memberId },
      select: {
        status: true,
        apporteurReseauId: true,
        publicationConsentVersion: true,
        publicationConsentAt: true,
        erasureRequestedAt: true,
      },
    });
    if (!m) return await terminer("non_rendu", "fiche_absente", "repli");
    if (m.erasureRequestedAt) return await terminer("non_rendu", "effacement", "repli");
    if (m.status !== STATUT_EN_PREPARATION || m.apporteurReseauId === null) {
      return await terminer("non_rendu", "statut_inattendu", "repli");
    }
    if (!aAccordV3(m)) return await terminer("non_rendu", "accord_v3_absent", "repli");
    // Sans l'examen, aucune page ne peut être déclarée « prête ».
    if (!(await deps.examenActif())) return await terminer("non_rendu", "examen_eteint", "repli");

    // 5. rédaction (`equipe.redaction_auto` est relu par `executerAmelioration` : éteint, les textes restent).
    try {
      const a = await db.teamPageAmelioration.create({
        data: {
          memberId,
          nature: "amelioration",
          etat: "en_attente",
          origineDemande: "preparation_auto",
          demandeePar: "systeme",
        },
        select: { id: true },
      });
      await deps.ameliorer(a.id);
    } catch {
      return await terminer("non_rendu", "redaction_erreur", "repli");
    }

    // 6. ressemblance avec les autres pages (éteint : aucune ligne).
    try {
      if (await deps.antiDoublonActif()) {
        const s = await db.teamPageAmelioration.create({
          data: {
            memberId,
            nature: "similarite",
            etat: "en_attente",
            origineDemande: "preparation_auto",
            demandeePar: "systeme",
          },
          select: { id: true },
        });
        await deps.similarite(s.id);
      }
    } catch {
      return await terminer("non_rendu", "similarite_erreur", "repli");
    }

    // 7. examen
    let examenId: string;
    try {
      const x = await db.teamPageExamen.create({
        data: {
          memberId,
          declencheur: "a_valider",
          demandePar: "systeme",
          etat: "en_attente",
        },
        select: { id: true },
      });
      examenId = x.id;
      await deps.examiner(examenId);
    } catch {
      return await terminer("non_rendu", "examen_erreur", "repli");
    }
    const examen = await db.teamPageExamen.findUnique({
      where: { id: examenId },
      select: { etat: true, verdict: true, raisons: true },
    });
    if (!examen || !peutPasserEnValidation(examen)) {
      const motif =
        examen?.verdict === "prete" ? "constat_majeur" : `examen_${examen?.verdict ?? "absent"}`;
      return await terminer("non_prete", motif, "terminee");
    }

    // 8. « prête » : la fiche attend la validation d'Axion-IA.com. Une seule ligne change ; jamais de publication.
    const r = await db.teamMember.updateMany({
      where: { id: memberId, status: STATUT_EN_PREPARATION, erasureRequestedAt: null },
      data: { status: "a_valider" },
    });
    if (r.count !== 1) return await terminer("non_rendu", "statut_inattendu", "repli");
    await db.teamMemberEvent
      .create({
        data: {
          memberId,
          action: "page_preparee",
          actor: "systeme",
          details: { chef: chefId, examen: examenId },
        },
      })
      .catch(() => undefined);
    await terminer("prete", "prete", "terminee");
    await Promise.resolve(deps.alerterPrete(memberId)).catch(() => undefined);
    return "prete";
  } catch {
    return await terminer("non_rendu", "erreur", "repli").catch(() => "non_rendu" as const);
  }
}
