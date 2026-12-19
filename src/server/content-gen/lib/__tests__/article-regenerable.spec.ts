// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ artFind: vi.fn(), jobFind: vi.fn(), jobFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findUnique: h.artFind },
    contentGenJob: { findUnique: h.jobFind, findFirst: h.jobFirst },
  },
}));

import { articleRegenerable } from "../article-regenerable";

beforeEach(() => {
  Object.values(h).forEach((m) => m.mockReset());
  h.jobFirst.mockResolvedValue(null);
});

describe("articleRegenerable (F130)", () => {
  it("article introuvable : refusé", async () => {
    h.artFind.mockResolvedValue(null);
    expect(await articleRegenerable("a")).toMatchObject({
      ok: false,
      motif: "article_introuvable",
    });
  });
  it("generatedByJobId nul : origine inconnue, refusé sans lire de job", async () => {
    h.artFind.mockResolvedValue({ generatedByJobId: null });
    const r = await articleRegenerable("a");
    expect(r).toMatchObject({ ok: false, motif: "origine_inconnue" });
    expect(h.jobFind).not.toHaveBeenCalled();
  });
  it("job source purgé : origine inconnue, refusé", async () => {
    h.artFind.mockResolvedValue({ generatedByJobId: "j" });
    h.jobFind.mockResolvedValue(null);
    const r = await articleRegenerable("a");
    expect(r).toMatchObject({ ok: false, motif: "job_source_introuvable" });
    if (!r.ok) expect(r.message).toMatch(/introuvable/);
  });
  it("job créé par le dépôt manuel : refusé, message en français", async () => {
    h.artFind.mockResolvedValue({ generatedByJobId: "j" });
    h.jobFind.mockResolvedValue({ createdBy: "depot-manuel" });
    const r = await articleRegenerable("a");
    expect(r).toMatchObject({ ok: false, motif: "depot_manuel" });
    if (!r.ok) expect(r.message).toMatch(/rédigé par un humain/);
  });
  it("article IA normal : accepté", async () => {
    h.artFind.mockResolvedValue({ generatedByJobId: "j" });
    h.jobFind.mockResolvedValue({ createdBy: "u1" });
    expect(await articleRegenerable("a")).toEqual({ ok: true });
  });
  it("createdBy nul (job automatique) : accepté", async () => {
    h.artFind.mockResolvedValue({ generatedByJobId: "j" });
    h.jobFind.mockResolvedValue({ createdBy: null });
    expect(await articleRegenerable("a")).toEqual({ ok: true });
  });
  it("côté worker : un refresh plus ancien encore actif sur le même article le refuse", async () => {
    h.artFind.mockResolvedValue({ generatedByJobId: "j" });
    h.jobFind.mockResolvedValue({ createdBy: "u1" });
    h.jobFirst.mockResolvedValue({ id: "autre" });
    const createdAt = new Date("2026-12-01T00:00:00Z");
    const r = await articleRegenerable("a", { id: "courant", createdAt });
    expect(r).toMatchObject({ ok: false, motif: "refresh_deja_en_file" });
    const where = h.jobFirst.mock.calls[0]![0].where;
    expect(where.id).toEqual({ not: "courant" });
    expect(where.OR[0]).toEqual({ createdAt: { lt: createdAt } });
  });
  it("type d'origine hors liste : refusé quand verifierType, accepté sinon", async () => {
    h.artFind.mockResolvedValue({ generatedByJobId: "j" });
    h.jobFind.mockResolvedValue({ createdBy: "u1", contentType: "landing_ville" });
    const r = await articleRegenerable("a", undefined, { verifierType: true });
    expect(r).toMatchObject({ ok: false, motif: "type_non_regenerable" });
    expect(await articleRegenerable("a")).toEqual({ ok: true });
  });
  it("type régénérable : accepté avec verifierType", async () => {
    h.artFind.mockResolvedValue({ generatedByJobId: "j" });
    h.jobFind.mockResolvedValue({ createdBy: "u1", contentType: "blog_article" });
    expect(await articleRegenerable("a", undefined, { verifierType: true })).toEqual({ ok: true });
  });
  it("garde jobCourant : bloque l'autre refresh plus ancien OU déjà plus avancé que queued", async () => {
    h.artFind.mockResolvedValue({ generatedByJobId: "j" });
    h.jobFind.mockResolvedValue({ createdBy: "u1" });
    const createdAt = new Date("2026-12-01T00:00:00Z");
    await articleRegenerable("a", { id: "courant", createdAt });
    const where = h.jobFirst.mock.calls[0]![0].where;
    expect(where.OR).toEqual([{ createdAt: { lt: createdAt } }, { status: { not: "queued" } }]);
    expect(where.id).toEqual({ not: "courant" });
  });
});
