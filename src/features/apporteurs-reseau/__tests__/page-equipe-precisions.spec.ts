import { describe, expect, it } from "vitest";

import {
  estMotifPrecision,
  MOTIFS_PRECISIONS_PAGE,
  texteMotifPrecision,
} from "../page-equipe-precisions";

describe("motifs de précisions de la page (B6a)", () => {
  it("compte 7 motifs, dont « autre »", () => {
    expect(MOTIFS_PRECISIONS_PAGE).toHaveLength(7);
    expect(MOTIFS_PRECISIONS_PAGE.map((m) => m.id)).toContain("autre");
  });
  it("reconnaît les identifiants de la liste et rien d'autre", () => {
    expect(estMotifPrecision("lieu")).toBe(true);
    expect(estMotifPrecision("inconnu")).toBe(false);
    expect(estMotifPrecision(3)).toBe(false);
  });
  it("rend la phrase du motif, et celle de « autre » pour une valeur inconnue", () => {
    expect(texteMotifPrecision("parcours_dates")).toBe(
      "Les périodes de votre parcours ne sont pas toutes lisibles.",
    );
    expect(texteMotifPrecision("x")).toBe("Nous avons une petite question sur votre page.");
  });
  it("aucune phrase n'impose ni ne presse", () => {
    for (const m of MOTIFS_PRECISIONS_PAGE)
      expect(m.texte).not.toMatch(/corrig|obligatoire|vous devez|il faut/i);
  });
});
