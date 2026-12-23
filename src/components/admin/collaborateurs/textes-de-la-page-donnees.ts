/**
 * Console (CON-1b) : prépare, côté serveur, les données de `TextesDeLaPage`. Ordre et questions viennent
 * de `SECTIONS_PAGE` (aucune liste locale) ; les textes, de TXT-1 (`lireToutesVersions`).
 */
import { SECTIONS_PAGE } from "@/lib/equipe/sections-page";
import { prisma } from "@/lib/prisma";
import { estQuestionAvecTexte } from "@/server/equipe/textes/ecrire";
import { lireToutesVersions, type TexteVersion } from "@/server/equipe/textes/lecture";

import type { EvenementAffiche, SectionAffichee, VersionAffichee } from "./TextesDeLaPage";

export interface TextesConsole {
  sections: SectionAffichee[];
  evenements: EvenementAffiche[];
}

/** Réponses brutes à plat : `{ commun, categorie }` (v2) ou clés directes. */
function reponsesBrutes(categoryAnswers: unknown): Record<string, string> {
  const r: Record<string, string> = {};
  const lire = (o: unknown) => {
    if (typeof o !== "object" || o === null) return;
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if (typeof v === "string") r[k] = v;
    }
  };
  lire(categoryAnswers);
  if (typeof categoryAnswers === "object" && categoryAnswers !== null) {
    const o = categoryAnswers as Record<string, unknown>;
    lire(o["commun"]);
    lire(o["categorie"]);
  }
  return r;
}

/** La plus récente ligne de cette version qui n'est pas écartée. */
function derniere(
  lignes: TexteVersion[],
  version: TexteVersion["version"],
): VersionAffichee | null {
  const l = lignes.find((x) => x.version === version && x.statut !== "ecartee");
  return l ? { texte: l.texte, le: l.creeLe.toISOString(), statut: l.statut } : null;
}

export async function chargerTextesConsole(m: {
  id: string;
  categoryAnswers: unknown;
}): Promise<TextesConsole> {
  const [versions, evenements] = await Promise.all([
    lireToutesVersions(m.id),
    prisma.teamMemberEvent.findMany({
      where: { memberId: m.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { action: true, actor: true, createdAt: true },
    }),
  ]);
  const brutes = reponsesBrutes(m.categoryAnswers);
  const sections = SECTIONS_PAGE.map((s) => ({
    id: s.id,
    titre: s.titre,
    questions: s.questions.filter(estQuestionAvecTexte).map((id) => {
      const lignes = versions[id] ?? [];
      // Texte en vigueur : la plus récente ligne en vigueur, sinon la réponse brute.
      const enVigueur = lignes.find((x) => x.statut === "en_vigueur")?.texte ?? brutes[id] ?? null;
      return {
        id,
        enVigueur,
        versions: {
          origine: derniere(lignes, "origine"),
          personne: derniere(lignes, "personne"),
          amelioree: derniere(lignes, "amelioree"),
          will: derniere(lignes, "will"),
        },
      };
    }),
  }));
  return {
    sections,
    evenements: evenements.map((e) => ({
      action: e.action,
      acteur: e.actor,
      le: e.createdAt.toISOString(),
    })),
  };
}
