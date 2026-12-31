// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "admin", listJobs: vi.fn(), retryJob: vi.fn() }));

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
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "px" }));
vi.mock("../../contrat-serveur", () => ({ rafraichirCompteurs: vi.fn() }));
vi.mock("@/server/actions/content-gen/jobs", () => ({
  listJobs: (...a: unknown[]) => h.listJobs(...a),
  retryJob: (...a: unknown[]) => h.retryJob(...a),
}));

import { CONFIRMATION_RELANCE, EnPanne } from "../EnPanne";
import { lireEnPanne, lirePagePanne } from "../panne";
import { relancerDepuisConsole } from "../actions-panne";

const ligne = {
  id: "j1",
  title: null,
  status: "failed",
  errorMessage: "fetch failed",
  createdAt: new Date("2026-12-30T08:00:00Z"),
  dernierEssaiAt: null,
};
const form = (champs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
};

describe("« En panne »", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.role = "admin";
    h.listJobs.mockResolvedValue({ rows: [ligne], total: 1, page: 1, totalPages: 1 });
  });

  it("job en échec sans texte : raison lisible, un bouton par article, aucune relance groupée", async () => {
    const donnees = await lireEnPanne(1);
    expect(h.listJobs).toHaveBeenCalledWith({ echecsRecents: true, page: 1 });
    const html = renderToStaticMarkup(<EnPanne adminPrefix="px" donnees={donnees} />);
    expect(html).toContain("Article sans titre");
    expect(html).toContain("Connexion impossible à un service");
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).not.toContain("content-gen");
  });

  it("la confirmation dit le remplacement et la nouvelle dépense", () => {
    expect(CONFIRMATION_RELANCE).toContain("sera remplacé");
    expect(CONFIRMATION_RELANCE).toContain("nouvelle dépense");
  });

  it("lecture en panne : « indisponible », jamais zéro", async () => {
    h.listJobs.mockRejectedValue(new Error("base"));
    const html = renderToStaticMarkup(<EnPanne adminPrefix="px" donnees={await lireEnPanne(1)} />);
    expect(html).toContain("indisponible");
    expect(html).not.toContain("0 en panne");
  });

  it("relancer : un seul article ; le refus est rendu tel quel", async () => {
    h.retryJob.mockResolvedValue({ ok: false, message: "La campagne est en pause." });
    await expect(
      relancerDepuisConsole(null, form({ adminPrefix: "px", id: "j1" })),
    ).resolves.toEqual({ ok: false, message: "La campagne est en pause." });
    expect(h.retryJob).toHaveBeenCalledTimes(1);
    h.retryJob.mockResolvedValue({ ok: true });
    await expect(
      relancerDepuisConsole(null, form({ adminPrefix: "px", id: "j1" })),
    ).rejects.toThrow(/NEXT_REDIRECT:\/fr\/px\/contenus\/relire\?relance=.*#en-panne/);
  });

  it("lecteur : aucune relance", async () => {
    h.role = "reader";
    await expect(
      relancerDepuisConsole(null, form({ adminPrefix: "px", id: "j1" })),
    ).resolves.toMatchObject({ ok: false });
    expect(h.retryJob).not.toHaveBeenCalled();
  });

  it("page de la liste : toute forme inattendue donne la première", () => {
    expect(lirePagePanne("3")).toBe(3);
    expect(lirePagePanne("0")).toBe(1);
    expect(lirePagePanne("x")).toBe(1);
  });
});
