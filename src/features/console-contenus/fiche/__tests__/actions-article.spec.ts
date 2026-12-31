import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "admin",
  findUnique: vi.fn(),
  update: vi.fn(),
  remplacer: vi.fn(),
  demote: vi.fn(),
  archive: vi.fn(),
  unarchive: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: h.role } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`NEXT_REDIRECT:${u}`);
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: { article: { findUnique: h.findUnique } } }));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "pfx" }));
vi.mock("../../contrat-serveur", () => ({ rafraichirCompteurs: vi.fn() }));
vi.mock("@/server/actions/content-gen/article", () => ({
  updateArticle: (...a: unknown[]) => h.update(...a),
  remplacerPassageHorsCorps: (...a: unknown[]) => h.remplacer(...a),
  demoteArticle: (...a: unknown[]) => h.demote(...a),
  archiveArticle: (...a: unknown[]) => h.archive(...a),
  unarchiveArticle: (...a: unknown[]) => h.unarchive(...a),
}));

import {
  corrigerTexteDepuisFiche,
  remettreEnLigneDepuisFiche,
  retirerDuSiteDepuisFiche,
} from "../actions-article";

const VUE = "2026-12-30T10:00:00.000Z";
function form(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries({ adminPrefix: "pfx", cle: "a-art1", ...champs })) {
    f.set(k, v);
  }
  return f;
}
const RETOUR = "/fr/pfx/contenus/article/a-art1";

describe("gestes sur un article", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.role = "admin";
    h.findUnique.mockResolvedValue({ updatedAt: new Date(VUE) });
    for (const m of [h.update, h.archive, h.unarchive]) m.mockResolvedValue({ ok: true });
  });

  it("corriger : champs vides non envoyés, comme avant", async () => {
    await expect(
      corrigerTexteDepuisFiche(
        null,
        form({ majVue: VUE, title: "T", body: "<p>x</p>", slug: "s", excerpt: " " }),
      ),
    ).rejects.toThrow(`NEXT_REDIRECT:${RETOUR}?fait=texte`);
    expect(h.update).toHaveBeenCalledWith({
      articleId: "art1",
      title: "T",
      body: "<p>x</p>",
      slug: "s",
    });
  });

  it("texte changé entre-temps : rien n'est écrit", async () => {
    await expect(
      corrigerTexteDepuisFiche(null, form({ majVue: "2026-12-01T00:00:00.000Z" })),
    ).resolves.toMatchObject({ ok: false });
    expect(h.update).not.toHaveBeenCalled();
  });

  it("retirer et remettre : l'action existante, refus rendu tel quel", async () => {
    await expect(retirerDuSiteDepuisFiche(null, form({}))).rejects.toThrow("fait=retire");
    expect(h.archive).toHaveBeenCalledWith("art1");
    h.unarchive.mockResolvedValue({ ok: false, message: "Refusée par la porte." });
    await expect(remettreEnLigneDepuisFiche(null, form({}))).resolves.toEqual({
      ok: false,
      message: "Refusée par la porte.",
    });
  });

  it("lecteur : aucune écriture ; autre préfixe ou autre clé : 404", async () => {
    h.role = "reader";
    await expect(retirerDuSiteDepuisFiche(null, form({}))).resolves.toMatchObject({ ok: false });
    expect(h.archive).not.toHaveBeenCalled();
    await expect(retirerDuSiteDepuisFiche(null, form({ adminPrefix: "x" }))).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    await expect(retirerDuSiteDepuisFiche(null, form({ cle: "j-1" }))).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
  });
});
