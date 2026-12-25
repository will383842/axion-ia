import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn<() => Promise<unknown>>(),
  updateMany: vi.fn(async (..._a: unknown[]) => ({ count: 1 })),
  recente: vi.fn(async (..._a: unknown[]): Promise<unknown> => null),
  valider301: vi.fn(async (..._a: unknown[]): Promise<unknown> => null),
  annuler301: vi.fn(async (..._a: unknown[]): Promise<unknown> => null),
  purger: vi.fn(async (..._a: unknown[]) => undefined),
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));

vi.mock("@/auth", () => ({ auth: () => m.auth() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1 })),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { seoOpportunite: { updateMany: m.updateMany, findFirst: m.recente } },
}));
vi.mock("@/server/seo-pilotage/redirections", () => ({
  validerRedirection: m.valider301,
  annulerRedirection: m.annuler301,
}));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge: m.purger }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));

import {
  annulerRedirectionIndexation,
  ecarterCorrectionIndexation,
  validerCorrectionIndexation,
} from "../pilotage-corrections-indexation";

const session = (role: string) =>
  m.auth.mockResolvedValue({ user: { id: "u1", email: "a@b.c", role } });
const form = () => {
  const f = new FormData();
  f.set("correctionId", "abc");
  return f;
};

describe("actions de décision des corrections d'indexation", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(["reader", "editor"])("rôle %s refusé : aucune écriture", async (role) => {
    session(role);
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(/forbidden/);
    await expect(ecarterCorrectionIndexation(form())).rejects.toThrow(/forbidden/);
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("sans session : refusé", async () => {
    m.auth.mockResolvedValue(null);
    await expect(validerCorrectionIndexation(form())).rejects.toThrow("unauthorized");
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("admin : Valider ne change QUE l'état, d'une ligne « m » encore ouverte", async () => {
    session("admin");
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(
      /REDIRECT:.*onglet=equipe&resultat=correction_validee/,
    );
    expect(m.updateMany).toHaveBeenCalledWith({
      where: { id: "abc", detecteur: "m", etat: "ouverte" },
      data: { etat: "traitee" },
    });
  });

  it("super_admin : Écarter", async () => {
    session("super_admin");
    await expect(ecarterCorrectionIndexation(form())).rejects.toThrow(
      /resultat=correction_ecartee/,
    );
    expect(m.updateMany.mock.calls[0]![0]).toMatchObject({ data: { etat: "ecartee" } });
  });

  it("ligne introuvable ou déjà tranchée : « introuvable », jamais une erreur", async () => {
    session("admin");
    m.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(/correction_introuvable/);
  });

  it("double clic : le second envoi rend le résultat du premier, dans la minute seulement", async () => {
    session("admin");
    m.updateMany.mockResolvedValue({ count: 0 });
    m.recente.mockResolvedValue({ details: { action: "corriger_liens" } });
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(/correction_validee/);
    await expect(ecarterCorrectionIndexation(form())).rejects.toThrow(/correction_ecartee/);
    const { where } = m.recente.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(where).toMatchObject({ id: "abc", detecteur: "m", etat: "traitee" });
    const depuis = (where["misAJourLe"] as { gt: Date }).gt.getTime();
    expect(Date.now() - depuis).toBeGreaterThanOrEqual(60_000);
    expect(Date.now() - depuis).toBeLessThan(65_000);
    m.updateMany.mockResolvedValue({ count: 1 });
    m.recente.mockResolvedValue(null);
  });

  it("identifiant absent : aucune écriture", async () => {
    session("admin");
    await expect(validerCorrectionIndexation(new FormData())).rejects.toThrow(
      /correction_introuvable/,
    );
    expect(m.updateMany).not.toHaveBeenCalled();
  });
});

describe("redirections 301 (SEO_REDIRECTIONS_ENABLED)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    session("admin");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("éteint : « Valider » garde le geste d'avant, aucune redirection", async () => {
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "false");
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(/correction_validee/);
    expect(m.valider301).not.toHaveBeenCalled();
  });

  it.each(["reader", "editor"])("rôle %s refusé : ni création ni annulation", async (role) => {
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "true");
    session(role);
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(/forbidden/);
    await expect(annulerRedirectionIndexation(new FormData())).rejects.toThrow(/forbidden/);
    expect(m.valider301).not.toHaveBeenCalled();
    expect(m.annuler301).not.toHaveBeenCalled();
  });

  it("allumé : crée la 301 au nom de l'administrateur et purge l'ancienne adresse", async () => {
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "true");
    m.valider301.mockResolvedValueOnce({ ok: true, source: "/fr/blog/a", cible: "/fr/blog/b" });
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(/redirection_creee/);
    expect(m.valider301.mock.calls[0]!.slice(1)).toEqual(["abc", "u1"]);
    expect(m.purger.mock.calls[0]![0]).toEqual(["/fr/blog/a"]);
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("allumé : un refus est dit et laisse la proposition ouverte ; une autre action ouvre un chantier", async () => {
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "true");
    m.valider301.mockResolvedValueOnce({ ok: false, motif: "plafond" });
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(/redirection_plafond/);
    expect(m.updateMany).not.toHaveBeenCalled();
    m.valider301.mockResolvedValueOnce({ ok: false, motif: "autre_action" });
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(/correction_validee/);
  });

  it("allumé, double clic : une correction simple vient d'être validée, jamais une redirection", async () => {
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "true");
    m.valider301.mockResolvedValue({ ok: false, motif: "introuvable" });
    m.recente.mockResolvedValueOnce({ details: { action: "corriger_liens" } });
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(/correction_validee/);
    // Redirection traitée par quelqu'un d'autre : « rien n'a changé sur le site » serait faux.
    m.recente.mockResolvedValueOnce({ details: { action: "redirection_301" } });
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(/redirection_introuvable/);
    expect(m.updateMany).not.toHaveBeenCalled();
    m.valider301.mockResolvedValue(null);
  });

  it("annule, purge, et reste possible interrupteur éteint", async () => {
    m.annuler301.mockResolvedValueOnce({ source: "/fr/blog/a", article: null });
    const f = new FormData();
    f.set("redirectionId", "r1");
    await expect(annulerRedirectionIndexation(f)).rejects.toThrow(/redirection_annulee/);
    expect(m.annuler301.mock.calls[0]!.slice(1)).toEqual(["r1", "u1"]);
    expect(m.purger.mock.calls[0]![0]).toEqual(["/fr/blog/a"]);
    await expect(annulerRedirectionIndexation(f)).rejects.toThrow(/redirection_introuvable/);
  });

  it("fusion annulée : purge aussi la liste ; article resté archivé, c'est dit", async () => {
    const f = new FormData();
    f.set("redirectionId", "r1");
    m.annuler301.mockResolvedValueOnce({ source: "/fr/blog/a", article: "rendu" });
    await expect(annulerRedirectionIndexation(f)).rejects.toThrow(/redirection_annulee/);
    expect(m.purger.mock.calls[0]![0]).toEqual(["/fr/blog/a", "/fr/blog", "/sitemap-blog.xml"]);
    m.annuler301.mockResolvedValueOnce({ source: "/fr/blog/a", article: "reste_archive" });
    await expect(annulerRedirectionIndexation(f)).rejects.toThrow(/fusion_annulee_article_archive/);
  });
});
