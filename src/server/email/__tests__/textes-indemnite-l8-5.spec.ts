// @vitest-environment node

/**
 * Lot L8-5 (F30/F31) — seuls les textes retenus en corbeille (étapes 4 et 5)
 * annoncent l'indemnité ; chacun se valide à part.
 */

import { describe, expect, it } from "vitest";

import { TEXTES_FORMATEUR } from "@/lib/email/templates/formateur-independant-textes";
import { VARIANTES_VALIDEES_A_PART } from "@/server/email/textes-formateurs-a-valider";

const PHRASE =
  "Votre contrat prévoit, pour une annulation à moins de 72 heures, la moitié des honoraires des journées annulées, hors forfait de déplacement. Elle vous sera réglée au plus tard 30 jours après la date de l'annulation.";

describe.each(["formateur-mission-retiree", "formateur-formation-annulee"] as const)(
  "%s",
  (gabarit) => {
    const v = TEXTES_FORMATEUR[gabarit].variantes;
    const texte = (i: number) => v[i]!.paragraphes.join(" ");

    it("les trois premières variantes, base comprise, ne promettent plus rien", () => {
      for (const i of [0, 1, 2]) expect(texte(i)).not.toMatch(/honoraires|réglée|indemnit/i);
    });

    it("les étapes 4 et 5 disent la condition des 72 heures et le délai de 30 jours", () => {
      expect(v).toHaveLength(5);
      for (const i of [3, 4]) expect(v[i]!.paragraphes).toContain(PHRASE);
      expect(texte(3)).toContain("n'aviez pas encore signée");
      expect(texte(4)).not.toContain("signée");
    });

    it("chacune se valide à part", () => {
      expect(VARIANTES_VALIDEES_A_PART[gabarit]?.[4]).toBe("indemnite-lettre-non-signee");
      expect(VARIANTES_VALIDEES_A_PART[gabarit]?.[5]).toBe("indemnite-sans-lettre");
    });
  },
);
