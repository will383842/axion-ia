import "server-only";

import { resoudreFicheEquipe } from "@/lib/equipe/collaborateurs";
import { accordDe } from "@/lib/equipe/depuis-membre";
import { type PaletteFiche, paletteDe } from "@/lib/equipe/palette";
import { prisma } from "@/lib/prisma";

export interface ContexteCarte {
  /** La page publique de la personne est en ligne MAINTENANT (même source que le lien du QR). */
  pageEnLigne: boolean;
  /** Palette de la fiche (`presenteeComme`), en ligne ou non ; `null` si elle ne dit rien. */
  palette: PaletteFiche | null;
  /** « f » ou « m » : la fiche tranche ; « n » : elle ne dit rien (le choix revient à l'onglet). */
  accordPage: "f" | "m" | "n";
}

const REPLI: ContexteCarte = { pageEnLigne: false, palette: null, accordPage: "n" };

/** Toute erreur : hors ligne, neutre, accord « n ». Ne lève jamais. */
export async function lireContexteCarte(dossierId: string): Promise<ContexteCarte> {
  try {
    const f = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: dossierId },
      select: { slug: true, categoryAnswers: true },
    });
    if (!f) return REPLI;
    const accordPage = accordDe({ categoryAnswers: f.categoryAnswers });
    const r = await resoudreFicheEquipe(f.slug);
    const enLigne = !!r && r.type === "membre" && r.membre.category === "apporteur";
    return {
      pageEnLigne: enLigne,
      palette: paletteDe(f.categoryAnswers),
      accordPage,
    };
  } catch {
    return REPLI;
  }
}
