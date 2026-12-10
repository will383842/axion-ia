/**
 * « Ma page web » (lot 7) : le chef traite une demande de modification d'une page EN LIGNE. Appelé par `executerChef`
 * quand la ligne `chef` porte `origine_demande = "modification_page"`.
 *
 * Règles de Will (10/12) :
 * - la page en ligne ne change JAMAIS ici : les nouveaux textes sont écrits en `proposition`, jamais « en vigueur ».
 *   Ce module n'importe pas `publier.ts` et ne passe aucune fiche à `publie` ou `a_valider` ;
 * - il ne touche que les sections visées : toute proposition de l'examen sur une autre section est écartée ;
 * - l'examen décide : une demande refusée par l'examen ne remplace rien (ses propositions sont écartées) et Will est
 *   alerté ; une demande « prête » attend le clic « Valider et publier » de la console, puis l'e-mail « mise à jour » ;
 * - le TEXTE de la demande n'est jamais journalisé : des identifiants et des codes seulement.
 *
 * Idempotent : la ligne n'est prise qu'une fois (`en_attente` → `en_cours`).
 */
import { prisma } from "@/lib/prisma";
import { COUT_ETAPE_ESTIME_USD, COUT_PAGE_MAX_USD } from "@/server/equipe/examen/bornes";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { verifierPlafonds } from "@/server/equipe/textes/plafonds";

import { coutPageAcceptable } from "../chef/blocage";
import { peutPasserEnValidation } from "../chef/executer";
import { MOTIF_MODIFICATION, SECTION_DEMANDE_MODIFICATION, constatsModification } from "./bornes";

export type IssueModification = "ignoree" | "eteinte" | "prete" | "non_prete" | "non_rendu";

export interface DepsModification {
  db: typeof prisma;
  interrupteurActif: () => Promise<boolean>;
  examenActif: () => Promise<boolean>;
  /** Vrai si on peut encore dépenser (coût de la page et plafonds du mois). */
  coutOk: (e: { memberId: string; depuis: Date }) => Promise<boolean>;
  /** Rédaction ciblée des sections visées, en `proposition`. */
  reprendre: (e: {
    memberId: string;
    ameliorationId: string;
    sections: readonly string[];
    nature: string;
    demande: string;
  }) => Promise<{
    propositions: readonly string[];
    retenues: readonly string[];
    plafond: string | null;
  }>;
  /** Examen des propositions (dossier + propositions par-dessus les textes en vigueur). */
  examiner: (e: {
    memberId: string;
    examenId: string;
    propositions: Record<string, string>;
  }) => Promise<unknown>;
  alerterPrete: (memberId: string) => Promise<unknown>;
  alerterBloquee: (memberId: string, motif: string) => Promise<unknown>;
}

async function reprendreParDefaut(
  e: Parameters<DepsModification["reprendre"]>[0],
): ReturnType<DepsModification["reprendre"]> {
  const { getVilleCore } = await import("@/content/villes/core");
  const { appelerModele } = await import("@/server/content-gen/pages-collaborateurs/appel-modele");
  const { reprendreSections } =
    await import("@/server/content-gen/pages-collaborateurs/examen/reprendre");
  const { construireDossierPage } = await import("@/server/equipe/examen/dossier");
  const m = await prisma.teamMember.findUnique({
    where: { id: e.memberId },
    select: { citySlug: true, departmentCode: true, afficherVille: true, categoryAnswers: true },
  });
  const res = await construireDossierPage(e.memberId, prisma);
  if (!m || !res) return { propositions: [], retenues: [], plafond: null };
  const commun =
    typeof m.categoryAnswers === "object" && m.categoryAnswers !== null
      ? (m.categoryAnswers as Record<string, unknown>)["commun"]
      : null;
  const presentee =
    typeof commun === "object" && commun !== null
      ? (commun as Record<string, unknown>)["presenteeComme"]
      : null;
  const genre = presentee === "collaboratrice" ? "collaboratrice" : "collaborateur";
  const nomVille = m.citySlug ? (getVilleCore(m.citySlug)?.nameFr ?? null) : null;
  const ville = m.afficherVille ? nomVille : null;
  const noms: Record<string, string> = {};
  res.dossier.secteurs.forEach((nom, i) => (noms[String(i + 1)] = nom));
  const r = await reprendreSections({
    db: prisma,
    appelerModele,
    examenId: e.ameliorationId,
    memberId: e.memberId,
    ameliorationId: e.ameliorationId,
    plan: e.sections.map((section) => ({ section, codes: [] })),
    textes: res.dossier.sections,
    // La demande est explicite et rien ne sort sans le clic de Will : le texte de Will peut être repris.
    sectionsDeWill: new Set<string>(),
    fiche: {
      genre,
      ville,
      departementCode: m.departmentCode ?? "",
      afficherVille: m.afficherVille,
    },
    villePropre: ville,
    nomsDeSecteur: noms,
    demande: { nature: e.nature, texte: e.demande },
  });
  return {
    propositions: r.propositions,
    retenues: Object.keys(r.retenues),
    plafond: r.plafond,
  };
}

const defaut = (): DepsModification => ({
  db: prisma,
  interrupteurActif: () => interrupteurEquipeActif(CLES_EQUIPE.modificationPage),
  examenActif: () => interrupteurEquipeActif(CLES_EQUIPE.examenPages),
  coutOk: async ({ memberId, depuis }) => {
    const r = await prisma.teamPageAmelioration.aggregate({
      where: { memberId, creeLe: { gte: depuis } },
      _sum: { coutUsd: true },
    });
    if (!coutPageAcceptable(Number(r._sum.coutUsd ?? 0), COUT_ETAPE_ESTIME_USD, COUT_PAGE_MAX_USD))
      return false;
    return (await verifierPlafonds(memberId, COUT_ETAPE_ESTIME_USD)).ok;
  },
  reprendre: reprendreParDefaut,
  examiner: async ({ examenId, propositions }) => {
    const { executerExamen, depsExamenParDefaut } =
      await import("@/server/content-gen/pages-collaborateurs/examen/examiner");
    const { construireDossierPage } = await import("@/server/equipe/examen/dossier");
    const base = depsExamenParDefaut();
    return executerExamen(examenId, {
      ...base,
      construireDossier: (id, db, options) =>
        construireDossierPage(id, db, { surcharges: { ...propositions, ...options?.surcharges } }),
    });
  },
  alerterPrete: async (id) =>
    (await import("@/server/equipe/chef/alertes")).alerterModificationPrete(id),
  alerterBloquee: async (id, motif) =>
    (await import("@/server/equipe/chef/alertes")).alerterModificationBloquee(id, motif),
});

export async function executerModification(
  chefId: string,
  deps: DepsModification = defaut(),
): Promise<IssueModification> {
  const { db } = deps;
  const ligne = await db.teamPageAmelioration.findUnique({
    where: { id: chefId },
    select: { id: true, memberId: true, nature: true, etat: true, constats: true, creeLe: true },
  });
  if (!ligne || ligne.nature !== "chef" || ligne.etat !== "en_attente") return "ignoree";
  const memberId = ligne.memberId;

  // Éteint : rien lu, rien appelé, rien écrit sur la page.
  if (!(await deps.interrupteurActif())) {
    await db.teamPageAmelioration.updateMany({
      where: { id: chefId, etat: "en_attente" },
      data: { etat: "eteinte", termineLe: new Date() },
    });
    return "eteinte";
  }
  const prise = await db.teamPageAmelioration.updateMany({
    where: { id: chefId, etat: "en_attente" },
    data: { etat: "en_cours", commenceLe: new Date() },
  });
  if (prise.count !== 1) return "ignoree";

  const c = constatsModification(ligne.constats);
  const depuis = (ligne.creeLe as Date | undefined) ?? new Date();
  let propositionsEcrites: string[] = [];

  const ecarter = async (ids: readonly string[]): Promise<void> => {
    if (ids.length === 0) return;
    await db.teamMemberTexte.updateMany({
      where: { id: { in: [...ids] }, memberId, statut: "proposition" },
      data: { statut: "ecartee" },
    });
  };
  const terminer = async (
    issue: IssueModification,
    motif: string,
    etat: "terminee" | "repli",
    extra: Record<string, unknown> = {},
  ): Promise<IssueModification> => {
    await db.teamPageAmelioration.update({
      where: { id: chefId },
      data: {
        etat,
        motif: motif.slice(0, 40),
        termineLe: new Date(),
        constats: {
          demande: c.demandeId,
          nature: c.nature,
          sections: c.sections,
          propositions: propositionsEcrites,
          ...extra,
        },
      },
    });
    return issue;
  };
  /** Rien ne remplace la page : on écarte ce qui a été écrit, on l'écrit en codes, on alerte Will. */
  const echouer = async (code: string): Promise<IssueModification> => {
    await ecarter(propositionsEcrites).catch(() => undefined);
    await db.teamMemberEvent
      .create({
        data: {
          memberId,
          action: "modification_bloquee",
          actor: "systeme",
          details: { chef: chefId, cause: code },
        },
      })
      .catch(() => undefined);
    const r = await terminer(
      "non_prete",
      `${MOTIF_MODIFICATION.bloqueePrefixe}${code}`,
      "terminee",
    );
    await Promise.resolve(deps.alerterBloquee(memberId, code)).catch(() => undefined);
    return r;
  };

  try {
    // Fiche : toujours EN LIGNE (jamais modifiée ici), pas d'effacement.
    const m = await db.teamMember.findUnique({
      where: { id: memberId },
      select: { status: true, erasureRequestedAt: true },
    });
    if (!m) return await echouer("fiche_absente");
    if (m.erasureRequestedAt || m.status !== "publie") return await echouer("pas_en_ligne");
    if (!(await deps.examenActif())) return await echouer("examen_eteint");

    // La demande : relue par son identifiant ET par la fiche (une autre fiche ne se lit jamais).
    if (!c.demandeId || c.sections.length === 0 || c.nature === null || c.nature === "photo") {
      return await echouer("demande_illisible");
    }
    const demande = await db.teamMemberTexte.findFirst({
      where: { id: c.demandeId, memberId, section: SECTION_DEMANDE_MODIFICATION },
      select: { texte: true },
    });
    if (!demande) return await echouer("demande_illisible");

    if (!(await deps.coutOk({ memberId, depuis }))) return await echouer("cout");
    const r = await deps.reprendre({
      memberId,
      ameliorationId: chefId,
      sections: c.sections,
      nature: c.nature,
      demande: demande.texte,
    });
    propositionsEcrites = [...r.propositions];
    if (r.plafond) return await echouer("cout");
    if (r.retenues.length === 0) return await echouer("sans_proposition");

    // Examen des propositions (la page en ligne n'est pas modifiée : les textes passent « par-dessus »).
    const lignes = await db.teamMemberTexte.findMany({
      where: { id: { in: propositionsEcrites }, memberId, statut: "proposition" },
      select: { section: true, texte: true },
    });
    const parSection: Record<string, string> = {};
    for (const l of lignes) parSection[l.section] = l.texte;

    if (!(await deps.coutOk({ memberId, depuis }))) return await echouer("cout");
    const x = await db.teamPageExamen.create({
      data: { memberId, declencheur: "a_valider", demandePar: "systeme", etat: "en_attente" },
      select: { id: true },
    });
    await deps.examiner({ memberId, examenId: x.id, propositions: parSection });
    const examen = await db.teamPageExamen.findUnique({
      where: { id: x.id },
      select: { etat: true, verdict: true, raisons: true, propositions: true },
    });

    // Une proposition de l'examen sur une section NON visée est écartée : seules les sections visées bougent.
    if (examen && Array.isArray(examen.propositions)) {
      const ids = examen.propositions.filter((i): i is string => typeof i === "string");
      const lues = await db.teamMemberTexte.findMany({
        where: { id: { in: ids }, memberId, statut: "proposition" },
        select: { id: true, section: true },
      });
      await ecarter(lues.filter((l) => !c.sections.includes(l.section)).map((l) => l.id));
      propositionsEcrites = [
        ...propositionsEcrites,
        ...lues.filter((l) => c.sections.includes(l.section)).map((l) => l.id),
      ];
    }

    if (!examen || !peutPasserEnValidation(examen)) {
      return await echouer(examen?.verdict === "bloquee" ? "examen_bloque" : "examen_refuse");
    }

    await db.teamMemberEvent
      .create({
        data: {
          memberId,
          action: "modification_preparee",
          actor: "systeme",
          details: { chef: chefId, examen: x.id, sections: c.sections },
        },
      })
      .catch(() => undefined);
    await terminer("prete", MOTIF_MODIFICATION.prete, "terminee", { examen: x.id });
    await Promise.resolve(deps.alerterPrete(memberId)).catch(() => undefined);
    return "prete";
  } catch {
    await ecarter(propositionsEcrites).catch(() => undefined);
    await terminer("non_rendu", "modif_erreur", "repli").catch(() => undefined);
    await Promise.resolve(deps.alerterBloquee(memberId, "erreur")).catch(() => undefined);
    return "non_rendu";
  }
}
