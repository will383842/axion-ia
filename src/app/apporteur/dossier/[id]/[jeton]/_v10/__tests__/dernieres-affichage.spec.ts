import { describe, expect, it } from "vitest";

import {
  resumeDesChangementsAppel,
  TEXTE_AVENANT_APPEL_V1,
} from "@/features/apporteurs-reseau/avenant-page/texte-option-appel";
import { TEXTE_AVENANT_PAGE_V1 } from "@/features/apporteurs-reseau/avenant-page/texte";

import { aererTexte, pointsDuResume, titreDuPoint } from "../dernieres/affichage";

/** Les mots seuls : les signes de mise en page (« # », puces) ne comptent pas. */
const mots = (t: string) => t.split(/\s+/).filter((m) => m !== "" && !/^(#+|-|•)$/.test(m));

describe("mise en page à l'affichage des avenants facultatifs", () => {
  it.each([
    ["option d'appel", TEXTE_AVENANT_APPEL_V1],
    ["demandes de la page", TEXTE_AVENANT_PAGE_V1],
  ])("%s : aucun mot ajouté, retiré ni déplacé", (_, texte) => {
    expect(mots(aererTexte(texte))).toEqual(mots(texte));
  });

  it("titres et éléments de liste sortent chacun dans leur bloc, sans « # » simple", () => {
    const rendu = aererTexte("# Titre\n### Article\n- un\n- deux\n1. trois");
    expect(rendu.split("\n\n")).toEqual(["## Titre", "### Article", "• un", "• deux", "1. trois"]);
  });

  it("le résumé de l'option d'appel : ce qu'elle apporte, puis TOUS les points moins favorables", () => {
    const { apporte, moins } = pointsDuResume(resumeDesChangementsAppel(TEXTE_AVENANT_APPEL_V1));
    expect(apporte).toHaveLength(6);
    expect(moins).toHaveLength(17);
    expect(moins.map(titreDuPoint).every((t) => t.startsWith("**"))).toBe(true);
  });
});
