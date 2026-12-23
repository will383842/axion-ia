import { describe, expect, it, vi } from "vitest";

vi.mock("@react-pdf/renderer", () => ({
  Document: () => null,
  Page: () => null,
  Text: () => null,
  View: () => null,
  StyleSheet: { create: (s: unknown) => s },
  Font: { register: vi.fn(), registerHyphenationCallback: vi.fn() },
  pdf: vi.fn(),
}));

import { CONTRAT_V2_MARKDOWN, CONTRAT_VERSION } from "../contrat-v2";
import {
  CONTRAT_V2_9_MARKDOWN,
  CONTRAT_VERSION_EN_SERVICE,
  TITRE_ARTICLE_PAGE_EQUIPE,
  gabaritDuContrat,
} from "../contrat-v2-9";
import { texteDuContrat, type ValeursContrat } from "../contrat-pdf";
import {
  CLAUSE_PAGE_EQUIPE,
  CLAUSE_PAGE_EQUIPE_EN_VIGUEUR,
  accordPageEquipeRecevable,
  peutDemanderSaPage,
} from "../page-equipe-regles";

const V = {
  identite: "Camille Martin",
  denomination: null,
  statutJuridique: "micro",
  siren: "123456789",
  siret: null,
  siege: "1 rue de la Paix, 75002 Paris",
  qualite: "",
  grilleDate: "1er décembre 2026",
} as unknown as ValeursContrat;

describe("contrat 2.9 : la clause « Ma page dans l'équipe du site »", () => {
  it("les nouveaux contrats sont en 2.9, le texte 2.8 reste en 2.8", () => {
    expect(CONTRAT_VERSION_EN_SERVICE).toBe("2.9");
    expect(CONTRAT_VERSION).toBe("2.8");
    expect(CLAUSE_PAGE_EQUIPE_EN_VIGUEUR).toBe(true);
  });

  it("un contrat 2.9 contient l'article et la clause, une seule fois, avant l'article 23", () => {
    const t = texteDuContrat(V);
    expect(t).toContain(TITRE_ARTICLE_PAGE_EQUIPE);
    expect(t).toContain(CLAUSE_PAGE_EQUIPE.texte);
    expect(t.split(TITRE_ARTICLE_PAGE_EQUIPE)).toHaveLength(2);
    expect(t.indexOf(TITRE_ARTICLE_PAGE_EQUIPE)).toBeLessThan(t.indexOf("### Article 23"));
    expect(t).not.toMatch(/\{\{[A-Z_]+\}\}/);
  });

  it("2.9 = 2.8 + le seul article : retirer l'article redonne le texte 2.8 à l'octet près", () => {
    const i = CONTRAT_V2_9_MARKDOWN.indexOf("### Article 22 ter");
    const j = CONTRAT_V2_9_MARKDOWN.indexOf("### Article 23");
    expect(CONTRAT_V2_9_MARKDOWN.slice(0, i) + CONTRAT_V2_9_MARKDOWN.slice(j)).toBe(
      CONTRAT_V2_MARKDOWN,
    );
  });

  it("un contrat 2.8 signé n'est pas modifié : il se reconstruit sans l'article", () => {
    expect(gabaritDuContrat("2.8")).toBe(CONTRAT_V2_MARKDOWN);
    expect(gabaritDuContrat(undefined)).toBe(CONTRAT_V2_MARKDOWN);
    const t28 = texteDuContrat(V, "2.8");
    expect(t28).not.toContain("Article 22 ter");
    expect(t28).not.toContain(CLAUSE_PAGE_EQUIPE.texte);
  });

  it("la clause : prénom seul, photo, case obligatoire, retrait à la fin, droits", () => {
    const c = CLAUSE_PAGE_EQUIPE.texte;
    expect(c).toMatch(/prénom seulement/);
    expect(c).toMatch(/photo/);
    expect(c).toMatch(/case/);
    expect(c).toMatch(/à la fin du contrat/);
    expect(c).toMatch(/retrait à tout moment/);
  });

  it("textes interdits absents de l'article ajouté", () => {
    const article = CONTRAT_V2_9_MARKDOWN.slice(
      CONTRAT_V2_9_MARKDOWN.indexOf("### Article 22 ter"),
      CONTRAT_V2_9_MARKDOWN.indexOf("### Article 23"),
    );
    for (const m of ["Grenoble", "Aucun gain garanti", "généré par IA", "Estonie", "€"]) {
      expect(article).not.toContain(m);
    }
    expect(article).not.toMatch(/\bOU\b/);
    expect(article).not.toMatch(/\d\s?(euros?|€)/i);
  });

  it("la demande de page marche pour un dossier signé en 2.8 (case) comme en 2.9", () => {
    const d = { statut: "signe", restreint: false, retireDuReseau: false } as const;
    expect(peutDemanderSaPage(d)).toBe(true);
    expect(accordPageEquipeRecevable(true)).toBe(true);
    expect(accordPageEquipeRecevable("on")).toBe(false);
  });
});
