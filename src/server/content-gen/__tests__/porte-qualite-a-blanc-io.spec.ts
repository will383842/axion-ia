/** `porteABlancPourFiche` : lit, juge, n'écrit RIEN (ni verdict, ni intention, ni fiche). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reviewFindUnique = vi.fn();
const articleFindFirst = vi.fn();
const verdictCreate = vi.fn();
const intentionAny = vi.fn();
const configLue = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewQueue: { findUnique: (a: unknown) => reviewFindUnique(a) },
    article: { findFirst: (a: unknown) => articleFindFirst(a) },
    contentQualityVerdict: { create: (a: unknown) => verdictCreate(a) },
    contentIntention: new Proxy({}, { get: () => (a: unknown) => intentionAny(a) }),
  },
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: (...a: unknown[]) => configLue(...a),
}));
vi.mock("@/server/content-gen/links/internal-link-catalog", () => ({
  getCatalogue: () => [],
}));

import { porteABlancPourFiche } from "../porte-qualite-a-blanc-io";

const mots = (n: number) => Array.from({ length: n }, () => "mot").join(" ");
const FAUTIVE = {
  title: "Ce que change la règle européenne pour les PME",
  metaTitle: "IA générative : ce que change la nouvelle règle européenne",
  metaDescription:
    "Ce que change la nouvelle règle européenne pour une PME : les obligations, les délais et les premiers gestes à adopter dès ce trimestre.",
  directAnswer: mots(48),
  bodyHtml: `<p>En bref</p><h2>A</h2><p>${mots(120)}</p><h2>B</h2><p>${mots(120)}</p><h2>C</h2><p>${mots(120)}</p>`,
};
const fiche = (sortie: unknown) => ({
  job: { id: "job-1", contentType: "blog_from_rss", outputJsonRaw: sortie, inputPayload: null },
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CONTENT_PORTE_QUALITE = "true";
  reviewFindUnique.mockResolvedValue(fiche(FAUTIVE));
  articleFindFirst.mockResolvedValue(null);
  configLue.mockResolvedValue(null);
});
afterEach(() => {
  delete process.env.CONTENT_PORTE_QUALITE;
});

describe("porteABlancPourFiche", () => {
  it("drapeau éteint : pas retenue, aucune lecture", async () => {
    delete process.env.CONTENT_PORTE_QUALITE;
    expect(await porteABlancPourFiche("rev-1")).toEqual({ retenue: false });
    expect(reviewFindUnique).not.toHaveBeenCalled();
    expect(configLue).not.toHaveBeenCalled();
  });

  it("article déjà inséré pour ce job : la porte ne sera pas rejouée, pas retenue", async () => {
    articleFindFirst.mockResolvedValue({ id: "art-1" });
    expect(await porteABlancPourFiche("rev-1")).toEqual({ retenue: false });
  });

  it("pas de job ou sortie non objet : pas retenue (les gardes existantes répondent)", async () => {
    reviewFindUnique.mockResolvedValue({ job: null });
    expect(await porteABlancPourFiche("rev-1")).toEqual({ retenue: false });
    reviewFindUnique.mockResolvedValue(fiche("texte"));
    expect(await porteABlancPourFiche("rev-1")).toEqual({ retenue: false });
  });

  it("sortie RSS fautive : retenue sur le FOND (B11 : Markdown), pas sur B07 (forme), AUCUNE écriture", async () => {
    const r = await porteABlancPourFiche("rev-1");
    expect(r.retenue).toBe(true);
    if (r.retenue) {
      expect(r.ids).toContain("B11");
      expect(r.ids).not.toContain("B07");
      expect(r.message.startsWith("Retenue par la porte qualité :")).toBe(true);
      expect(r.message).toContain("Rien n'est approuvé.");
    }
    expect(verdictCreate).not.toHaveBeenCalled();
    expect(intentionAny).not.toHaveBeenCalled();
  });

  it("sortie inexploitable (aucun corps lisible) : retenue, comme le worker, sans écriture", async () => {
    reviewFindUnique.mockResolvedValue(fiche({ title: "x" }));
    const r = await porteABlancPourFiche("rev-1");
    expect(r).toMatchObject({ retenue: true, ids: ["SORTIE_INEXPLOITABLE"] });
    if (r.retenue) expect(r.message).toContain("inexploitable");
    expect(verdictCreate).not.toHaveBeenCalled();
  });

  it("refus B03 : le message cite les montants et la phrase en cause", async () => {
    reviewFindUnique.mockResolvedValue(
      fiche({ ...FAUTIVE, bodyHtml: `${FAUTIVE.bodyHtml}<p>Nous facturons 123 € HT.</p>` }),
    );
    const r = await porteABlancPourFiche("rev-1");
    expect(r.retenue).toBe(true);
    if (r.retenue) {
      expect(r.ids).toContain("B03");
      expect(r.message).toContain("123 €");
      expect(r.message).toContain("« Nous facturons 123 € HT. »");
    }
  });

  it("refus B03 très long : 600 signes au plus, les montants d'abord", async () => {
    const phrases = Array.from(
      { length: 12 },
      (_, i) => `<p>Nous facturons ${121 + i} € HT ${"pour ce travail ".repeat(25)}.</p>`,
    ).join("");
    reviewFindUnique.mockResolvedValue(
      fiche({ ...FAUTIVE, bodyHtml: `${FAUTIVE.bodyHtml}${phrases}` }),
    );
    const r = await porteABlancPourFiche("rev-1");
    if (!r.retenue) throw new Error("attendu : retenue");
    expect(r.message.length).toBeLessThanOrEqual(600);
    for (let i = 0; i < 12; i++) expect(r.message).toContain(`${121 + i} €`);
    expect(r.message.indexOf("132 €")).toBeLessThan(r.message.indexOf("«"));
    expect(r.message).toMatch(/approuvez de nouveau\. Rien n'est approuvé\.$/);
  });

  it("réglages illisibles : retenue REGLAGES", async () => {
    configLue.mockResolvedValue({ h2Min: "pas un nombre" });
    const r = await porteABlancPourFiche("rev-1");
    expect(r).toMatchObject({ retenue: true, ids: ["REGLAGES"] });
    expect(verdictCreate).not.toHaveBeenCalled();
  });

  it("panne de lecture : échec ouvert (le worker reste le point final)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    reviewFindUnique.mockRejectedValue(new Error("base"));
    expect(await porteABlancPourFiche("rev-1")).toEqual({ retenue: false, illisible: true });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
