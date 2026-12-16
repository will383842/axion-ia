import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ membre: vi.fn(), fiche: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findUnique: h.membre } } }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: h.fiche }));

import { lireContexteCarte } from "../carte-visite-donnees";
import { apparenceCarte } from "../carte-visite-palettes";

const REPLI = { pageEnLigne: false, palette: null, accordPage: "n" };
const reponses = (commun: Record<string, unknown>) => ({ commun, categorie: {} });

beforeEach(() => {
  h.membre.mockReset();
  h.fiche.mockReset();
});

describe("lireContexteCarte", () => {
  it("fiche en ligne, accord « f » verrouillé, palette de la fiche", async () => {
    h.membre.mockResolvedValue({
      slug: "a-1",
      categoryAnswers: reponses({ presenteeComme: "collaboratrice" }),
    });
    h.fiche.mockResolvedValue({ type: "membre", membre: { slug: "a-1", category: "apporteur" } });
    const c = await lireContexteCarte("id");
    expect(c.pageEnLigne).toBe(true);
    expect(c.palette).toBe("collaboratrice");
    expect(c.accordPage).toBe("f");
  });
  it("fiche hors ligne : la palette et l'accord de la fiche restent connus", async () => {
    h.membre.mockResolvedValue({
      slug: "a-1",
      categoryAnswers: reponses({ presenteeComme: "collaborateur" }),
    });
    h.fiche.mockResolvedValue({ type: "retire" });
    const c = await lireContexteCarte("id");
    expect(c.pageEnLigne).toBe(false);
    expect(c.palette).toBe("collaborateur");
    expect(c.accordPage).toBe("m");
  });
  it("accord « n » : le choix revient à l'onglet", async () => {
    h.membre.mockResolvedValue({ slug: "a-1", categoryAnswers: reponses({}) });
    h.fiche.mockResolvedValue({ type: "membre", membre: { slug: "a-1", category: "apporteur" } });
    expect((await lireContexteCarte("id")).accordPage).toBe("n");
  });
  it("palette renseignée mais accordPage « n » : apparenceCarte s'appuie sur la palette seule", () => {
    expect(apparenceCarte({ palette: "collaboratrice", accordPage: "n" }, null)).toMatchObject({
      cle: "collaboratrice",
      accord: "f",
      connu: true,
    });
    expect(apparenceCarte({ palette: "collaborateur", accordPage: "n" }, "f")).toMatchObject({
      cle: "collaborateur",
      accord: "m",
      connu: true,
    });
  });
  it("pas de fiche, ou erreur Prisma : hors ligne, neutre, « n »", async () => {
    h.membre.mockResolvedValue(null);
    expect(await lireContexteCarte("id")).toEqual(REPLI);
    h.membre.mockRejectedValue(new Error("base en panne"));
    expect(await lireContexteCarte("id")).toEqual(REPLI);
  });
});
