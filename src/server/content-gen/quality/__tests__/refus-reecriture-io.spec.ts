import { beforeEach, describe, expect, it, vi } from "vitest";
import { CAMPAGNE_MAJ } from "../file-maj-articles";

const h = vi.hoisted(() => {
  const refus = {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(async () => ({})),
    update: vi.fn(async () => ({})),
    updateMany: vi.fn(),
  };
  const tx = {
    refusReecriture: refus,
    articleTranslation: { findFirst: vi.fn() },
  };
  return {
    refus,
    tx,
    ecrire: vi.fn(async () => ({ id: "m" })),
    prisma: {
      refusReecriture: refus,
      $transaction: async (f: (t: typeof tx) => Promise<unknown>) => f(tx),
    },
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("../../../seo-pilotage/actions/journal", () => ({ ecrireCorpsJournalise: h.ecrire }));

import {
  articlesAvecRefus,
  consignerRefusReecriture,
  rejeterRefus,
  validerRefus,
} from "../refus-reecriture-io";

const ligne = {
  id: "r1",
  articleId: "a1",
  texteAvant: "<p>avant</p>",
  texteApres: "<p>après</p>",
  raison: "doctrine",
};

beforeEach(() => vi.clearAllMocks());

describe("refus-reecriture-io", () => {
  it("consigne : crée, ou met à jour le refus encore à valider", async () => {
    const r = {
      source: "cas" as const,
      articleId: "a1",
      slug: "s",
      titre: "t",
      texteAvant: "a",
      texteApres: "b",
      raison: "x",
    };
    h.refus.findFirst.mockResolvedValueOnce(null);
    await consignerRefusReecriture(r);
    expect(h.refus.create).toHaveBeenCalledTimes(1);
    h.refus.findFirst.mockResolvedValueOnce({ id: "r1" });
    await consignerRefusReecriture(r);
    expect(h.refus.update).toHaveBeenCalledTimes(1);
    expect(h.refus.create).toHaveBeenCalledTimes(1);
  });

  it("articlesAvecRefus : table absente = ensemble vide", async () => {
    h.refus.findMany.mockRejectedValueOnce(new Error("P2021"));
    expect((await articlesAvecRefus("cas")).size).toBe(0);
    h.refus.findMany.mockResolvedValueOnce([{ articleId: "a1" }]);
    expect((await articlesAvecRefus("cas")).has("a1")).toBe(true);
  });

  it("articlesAvecRefus : la campagne filtre sur le préfixe de la raison, absente = tout", async () => {
    h.refus.findMany.mockResolvedValue([]);
    await articlesAvecRefus("maj_articles");
    expect(h.refus.findMany).toHaveBeenLastCalledWith({
      where: { source: "maj_articles" },
      select: { articleId: true },
    });
    await articlesAvecRefus("maj_articles", "2026-12-faq6");
    // (la campagne en cours est distincte : ses refus seuls comptent)
    expect(CAMPAGNE_MAJ).not.toBe("2026-12-faq6");
    // La campagne « faits vérifiés » (1re) est close aussi : ses refus ne comptent plus.
    expect(CAMPAGNE_MAJ).not.toBe("2026-12-faits-verifies");
    expect(CAMPAGNE_MAJ).not.toBe("2026-12-faits-verifies-2");
    expect(CAMPAGNE_MAJ).toBe("2026-12-faits-verifies-3");
    expect(h.refus.findMany).toHaveBeenLastCalledWith({
      where: { source: "maj_articles", raison: { startsWith: "[2026-12-faq6]" } },
      select: { articleId: true },
    });
  });

  it("valider : un refus maj_articles hors campagne est refusé, préfixé il passe", async () => {
    const maj = { ...ligne, source: "maj_articles" };
    h.refus.updateMany.mockResolvedValue({ count: 1 });
    h.tx.articleTranslation.findFirst.mockResolvedValue({ body: "<p>avant</p>" });
    h.refus.findFirst.mockResolvedValue(maj);
    await expect(validerRefus("r1", "u1")).rejects.toThrow(/antérieur/);
    expect(h.refus.updateMany).not.toHaveBeenCalled();
    expect(h.ecrire).not.toHaveBeenCalled();
    // Refus de la campagne précédente (« faq6 ») : ne se valide plus.
    h.refus.findFirst.mockResolvedValue({ ...maj, raison: "[2026-12-faq6] doctrine" });
    await expect(validerRefus("r1", "u1")).rejects.toThrow(/antérieur/);
    expect(h.ecrire).not.toHaveBeenCalled();
    h.refus.findFirst.mockResolvedValue({ ...maj, raison: `[${CAMPAGNE_MAJ}] doctrine` });
    await validerRefus("r1", "u1");
    expect(h.ecrire).toHaveBeenCalledTimes(1);
  });

  it("valider : publie le texte après, journalisé, au nom de l'administrateur", async () => {
    h.refus.findFirst.mockResolvedValue(ligne);
    h.refus.updateMany.mockResolvedValue({ count: 1 });
    h.tx.articleTranslation.findFirst.mockResolvedValue({ body: "<p>avant</p>" });
    await validerRefus("r1", "u1");
    expect(h.ecrire).toHaveBeenCalledWith(
      h.tx,
      expect.objectContaining({
        articleId: "a1",
        html: "<p>après</p>",
        texteBrut: "après",
        decidePar: "u1",
      }),
    );
  });

  it("valider : refuse si le texte publié a changé depuis, sans écrire", async () => {
    h.refus.findFirst.mockResolvedValue(ligne);
    h.refus.updateMany.mockResolvedValue({ count: 1 });
    h.tx.articleTranslation.findFirst.mockResolvedValue({ body: "<p>autre</p>" });
    await expect(validerRefus("r1", "u1")).rejects.toThrow(/a changé/);
    expect(h.ecrire).not.toHaveBeenCalled();
  });

  it("valider : déjà tranché = erreur, rien d'écrit", async () => {
    h.refus.findFirst.mockResolvedValue(null);
    await expect(validerRefus("r1", "u1")).rejects.toThrow(/déjà tranché/);
    h.refus.findFirst.mockResolvedValue(ligne);
    h.refus.updateMany.mockResolvedValue({ count: 0 });
    await expect(validerRefus("r1", "u1")).rejects.toThrow(/déjà tranché/);
    expect(h.ecrire).not.toHaveBeenCalled();
  });

  it("rejeter : passe en « rejete » sans toucher à l'article", async () => {
    h.refus.updateMany.mockResolvedValue({ count: 1 });
    await rejeterRefus("r1", "u1");
    expect(h.refus.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ statut: "rejete" }) }),
    );
    expect(h.ecrire).not.toHaveBeenCalled();
    h.refus.updateMany.mockResolvedValue({ count: 0 });
    await expect(rejeterRefus("r1", "u1")).rejects.toThrow(/déjà tranché/);
  });
});
