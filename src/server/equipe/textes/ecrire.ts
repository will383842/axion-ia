/**
 * Écriture des textes d'une page de collaborateur : CRÉATION SEULEMENT.
 * Aucune mise à jour de `texte`, aucune suppression (l'effacement passe par la cascade de la clé étrangère).
 * Ce module n'importe rien du code d'amélioration des textes ; seul celui-ci importe ce module, jamais l'inverse.
 */
import { corrigerMarque } from "@/lib/equipe/corriger-marque";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { SECTIONS_PAGE } from "@/lib/equipe/sections-page";
import type { IdQuestion, StatutTexte, VersionTexte } from "./types";

/** Client Prisma ou transaction : seules les deux tables touchées. */
export type ClientTextes = Pick<typeof prisma, "teamMemberTexte" | "teamMember">;

/**
 * Questions qui ont une ligne de texte : toutes celles de `SECTIONS_PAGE`, moins les périodes,
 * les noms de secteur, `langues` et `reseaux` (jamais des lignes de cette table).
 */
const QUESTIONS_AVEC_TEXTE: ReadonlySet<IdQuestion> = new Set(
  SECTIONS_PAGE.flatMap((s) =>
    s.questions.filter((q) => !(s.questionsNonAmeliorables ?? []).includes(q)),
  ).filter((q) => !/_periode$/.test(q)),
);

export function estQuestionAvecTexte(section: string): boolean {
  return QUESTIONS_AVEC_TEXTE.has(section);
}

export function listerQuestionsAvecTexte(): IdQuestion[] {
  return [...QUESTIONS_AVEC_TEXTE];
}

export interface EntreeTexte {
  memberId: string;
  section: IdQuestion;
  version: VersionTexte;
  texte: string;
  auteur: "personne" | "systeme" | string;
  changeLeFond?: boolean;
  ameliorationId?: string | null;
  statut?: StatutTexte;
}

// Les textes vivent hors de TeamMember : sans ce geste, le lastmod des plans du site, le dateModified du ProfilePage et « Mis à jour le » restent figés après une retouche.
export async function avancerDateFiche(tx: ClientTextes, memberId: string): Promise<void> {
  await tx.teamMember.update({ where: { id: memberId }, data: { updatedAt: new Date() } });
}

export async function ecrireTexte(
  e: EntreeTexte,
  tx: ClientTextes = prisma,
): Promise<{ id: string }> {
  if (!estQuestionAvecTexte(e.section)) throw new Error(`section refusée : ${e.section}`);
  if (e.texte.trim() === "") throw new Error("texte vide refusé");
  if (e.changeLeFond === true && e.version !== "will") {
    throw new Error("changeLeFond n'existe que pour la version will");
  }
  // Un texte publié ne contient jamais « Axion-IA » nu : correction à l'écriture (13/12/2026).
  const texte = corrigerMarque(e.texte);
  const statut: StatutTexte = e.statut ?? "en_vigueur";
  const ligne = await tx.teamMemberTexte.create({
    data: {
      memberId: e.memberId,
      section: e.section,
      version: e.version,
      statut,
      texte,
      auteur: e.auteur,
      ameliorationId: e.ameliorationId ?? null,
      empreinte: createHash("sha256").update(texte).digest("hex"),
      changeLeFond: e.changeLeFond === true,
    },
    select: { id: true },
  });
  if (statut === "en_vigueur") await avancerDateFiche(tx, e.memberId);
  return { id: ligne.id };
}

/**
 * Une ligne `origine` par question texte NON VIDE. Appelée DANS la transaction d'envoi des réponses.
 * Retourne le nombre de lignes créées.
 */
export async function ecrireTextesOrigine(
  tx: ClientTextes,
  memberId: string,
  reponses: Record<IdQuestion, string>,
  auteur: "personne" | "systeme" | string = "personne",
): Promise<number> {
  let n = 0;
  for (const section of listerQuestionsAvecTexte()) {
    const texte = reponses[section];
    if (typeof texte !== "string" || texte.trim() === "") continue;
    await ecrireTexte({ memberId, section, version: "origine", texte, auteur }, tx);
    n += 1;
  }
  return n;
}

/** Seul changement permis d'une ligne : `proposition` → `ecartee` ou `proposition` → `en_vigueur`. */
export async function changerStatutTexte(
  id: string,
  de: StatutTexte,
  vers: StatutTexte,
  tx: ClientTextes = prisma,
): Promise<void> {
  if (de !== "proposition" || (vers !== "ecartee" && vers !== "en_vigueur")) {
    throw new Error(`changement de statut refusé : ${de} → ${vers}`);
  }
  const r = await tx.teamMemberTexte.updateMany({
    where: { id, statut: de },
    data: { statut: vers },
  });
  if (vers === "en_vigueur" && r.count > 0) {
    const l = await tx.teamMemberTexte.findUnique({ where: { id }, select: { memberId: true } });
    if (l) await avancerDateFiche(tx, l.memberId);
  }
}
