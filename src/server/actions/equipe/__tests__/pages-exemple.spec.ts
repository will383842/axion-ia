/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  revalidatePath: vi.fn(),
  tm: { findFirst: vi.fn() },
  ss: { upsert: vi.fn() },
  log: { create: vi.fn() },
}));

vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: m.tm, siteSetting: m.ss, activityLog: m.log },
}));

import { enregistrerPagesExempleAction } from "../pages-exemple";

const ID = "11111111-1111-4111-8111-111111111111";
function fd(texte: string): FormData {
  const f = new FormData();
  f.set("adresses", texte);
  return f;
}
const session = (role: string) => m.auth.mockResolvedValue({ user: { id: ID, role } });

describe("enregistrerPagesExempleAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.tm.findFirst.mockImplementation(async ({ where }: { where: { slug: string } }) =>
      where.slug === "paul-nantes" ? { id: "t1" } : null,
    );
    m.ss.upsert.mockResolvedValue({});
    m.log.create.mockResolvedValue({});
  });

  it("admin simple : écriture refusée", async () => {
    session("admin");
    const r = await enregistrerPagesExempleAction(null, fd("paul-nantes"));
    expect(r.ok).toBe(false);
    expect(m.ss.upsert).not.toHaveBeenCalled();
  });

  it("sans session : refusée", async () => {
    m.auth.mockResolvedValue(null);
    expect((await enregistrerPagesExempleAction(null, fd("paul-nantes"))).ok).toBe(false);
    expect(m.ss.upsert).not.toHaveBeenCalled();
  });

  it("super_admin : enregistrée, journalisée sans la valeur", async () => {
    session("super_admin");
    const r = await enregistrerPagesExempleAction(null, fd("/fr/equipe/paul-nantes\n"));
    expect(r).toEqual({ ok: true });
    const arg = m.ss.upsert.mock.calls[0]![0];
    expect(arg.where).toEqual({ key: "equipe.pages_exemple" });
    expect(arg.create.value).toEqual({ slugs: ["paul-nantes"] });
    expect(arg.create.updatedByAdminId).toBe(ID);
    const journal = m.log.create.mock.calls[0]![0];
    expect(journal.data.action).toBe("equipe.pages_exemple");
    expect(JSON.stringify(journal.data.changes ?? {})).not.toContain("paul-nantes");
  });

  it("slug non publié : refus avec le message exact", async () => {
    session("super_admin");
    const r = await enregistrerPagesExempleAction(null, fd("marie-lyon"));
    expect(r).toEqual({ ok: false, erreur: "Cette page n'est pas en ligne : marie-lyon" });
    expect(m.ss.upsert).not.toHaveBeenCalled();
  });

  it("vide : enregistre une liste vide (retour à la page de Williams)", async () => {
    session("super_admin");
    const r = await enregistrerPagesExempleAction(null, fd("  \n "));
    expect(r.ok).toBe(true);
    expect(m.ss.upsert.mock.calls[0]![0].create.value).toEqual({ slugs: [] });
  });

  it("plus de trois adresses : refus", async () => {
    session("super_admin");
    m.tm.findFirst.mockResolvedValue({ id: "t" });
    const r = await enregistrerPagesExempleAction(null, fd("a\nb\nc\nd"));
    expect(r.ok).toBe(false);
    expect(m.ss.upsert).not.toHaveBeenCalled();
  });

  it("une page est « en ligne » seulement si publiée, sans effacement demandé, accord donné", async () => {
    session("super_admin");
    await enregistrerPagesExempleAction(null, fd("paul-nantes"));
    expect(m.tm.findFirst.mock.calls[0]![0].where).toEqual({
      slug: "paul-nantes",
      status: "publie",
      erasureRequestedAt: null,
      publicationConsentAt: { not: null },
    });
  });

  it("adresse de forme invalide : refus sans lire la base", async () => {
    session("super_admin");
    m.tm.findFirst.mockResolvedValue({ id: "t" });
    const r = await enregistrerPagesExempleAction(null, fd("a_b"));
    expect(r).toEqual({ ok: false, erreur: "Cette page n'est pas en ligne : a_b" });
    expect(m.tm.findFirst).not.toHaveBeenCalled();
    expect(m.ss.upsert).not.toHaveBeenCalled();
  });
});
