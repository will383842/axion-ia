import { describe, expect, it } from "vitest";

import {
  resumeDesChangementsAppel,
  TEXTE_AVENANT_APPEL_V1,
} from "@/features/apporteurs-reseau/avenant-page/texte-option-appel";
import { TEXTE_AVENANT_PAGE_V1 } from "@/features/apporteurs-reseau/avenant-page/texte";
import { RESUME_CE_QUI_CHANGE } from "@/features/apporteurs-reseau/avenant/resume-changements";

import { aererTexte, ligneDuPoint, partagerResume, pointsDuResume } from "../dernieres/affichage";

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
  });

  it("chaque ligne moins favorable se comprend seule : un début du point, mot pour mot, phrase finie", () => {
    const { moins } = pointsDuResume(resumeDesChangementsAppel(TEXTE_AVENANT_APPEL_V1));
    const lignes = moins.map(ligneDuPoint);
    lignes.forEach((l, i) => {
      expect(moins[i]!.startsWith(l), l).toBe(true);
      expect(l, l).toMatch(/\.(\*\*)?$/);
      // Ce que la ligne laisse au texte replié ne parle jamais d'une commission ni d'une réservation perdue.
      expect(moins[i]!.slice(l.length), l).not.toMatch(/commission|réserv/i);
    });
    expect(lignes[1]).toContain("deux heures seulement");
    expect(lignes[7]).toContain("une commission déjà versée est reprise");
    expect(lignes[12]).toContain("ne vous est pas proposée et n'ouvre droit à aucune commission");
    expect(lignes[13]).toContain("si votre SIREN n'est pas actif");
  });

  it.each(Object.entries(RESUME_CE_QUI_CHANGE))(
    "résumé %s : aucune ligne perdue, le défavorable à part, « Elle » suit la ligne dont elle parle",
    (_, lignes) => {
      const { autres, moins } = partagerResume(lignes);
      expect([...autres, ...moins].sort()).toEqual([...lignes].sort());
      expect(autres.join(" ")).not.toMatch(/moins favorable/i);
      for (const groupe of [autres, moins])
        groupe.forEach((l, i) => {
          if (l.startsWith("Elle ")) expect(groupe[i - 1]).toBe(lignes[lignes.indexOf(l) - 1]);
        });
    },
  );
});
