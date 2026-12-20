import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  session: vi.fn(),
  deplacer: vi.fn(),
  revalidate: vi.fn(),
}));

vi.mock("../_auth", () => ({
  requireAdmin: async () => ({ userId: "u", email: "a@b.c", role: "admin" }),
  requireAdminWriteRateLimited: m.session,
}));
vi.mock("@/server/content-gen/plan-365/jours-deplaces-io", () => ({
  deplacerSujet: m.deplacer,
}));
vi.mock("@/server/content-gen/plan-365/vue-console-io", () => ({
  lireParJourPlan365: vi.fn(),
  lireVuePlan365: vi.fn(),
  remettreJobEnJeu: vi.fn(),
  remettrePerimeEnJeu: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidate }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

import { deplacerSujetPlan365Action } from "../plan-365";

function form(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}
const OK = { id: "C035", jour: "2027-03-01", retour: "/fr/x/contenus/article/s-C035" };

async function cible(f: FormData): Promise<string> {
  try {
    await deplacerSujetPlan365Action(f);
  } catch (e) {
    return (e as Error).message.replace("REDIRECT:", "");
  }
  return "AUCUNE REDIRECTION";
}

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.session.mockResolvedValue({ userId: "u1", email: "a@b.c", role: "admin" });
  m.deplacer.mockResolvedValue({ ok: true });
});

describe("deplacerSujetPlan365Action", () => {
  it("administrateur : déplace, revalide, redirige avec fait=deplace", async () => {
    const url = await cible(form(OK));
    expect(url).toBe("/fr/x/contenus/article/s-C035?fait=deplace");
    expect(m.deplacer).toHaveBeenCalledWith("C035", "2027-03-01", { userId: "u1", email: "a@b.c" });
    expect(m.revalidate).toHaveBeenCalledWith("/fr/x/contenus/article/s-C035");
    expect(m.revalidate).toHaveBeenCalledWith("/fr/x/contenus/calendrier");
    expect(url).not.toContain("deplace=1");
  });

  it.each(["editor", "reader", "inconnu"])("rôle %s refusé, rien d'écrit", async (role) => {
    m.session.mockResolvedValue({ userId: "u1", email: "a@b.c", role });
    const url = await cible(form(OK));
    expect(url).toContain("erreur=" + encodeURIComponent("Réservé aux administrateurs"));
    expect(m.deplacer).not.toHaveBeenCalled();
  });

  it("super_admin accepté", async () => {
    m.session.mockResolvedValue({ userId: "u1", email: "a@b.c", role: "super_admin" });
    expect(await cible(form(OK))).toContain("fait=deplace");
  });

  it.each([
    ["id hors forme", { ...OK, id: "c035; DROP" }],
    ["date mal formée", { ...OK, jour: "1/3/2027" }],
    ["jour non calendaire", { ...OK, jour: "2027-02-30" }],
    ["champ en trop", { ...OK, extra: "x" }],
    ["champ manquant", { id: OK.id, retour: OK.retour }],
  ])("Zod refuse : %s", async (_n, champs) => {
    const url = await cible(form(champs as Record<string, string>));
    expect(url).toContain("erreur=");
    expect(url).not.toContain("DROP");
    expect(m.deplacer).not.toHaveBeenCalled();
  });

  it("ignore les champs $ACTION ajoutés par Next", async () => {
    const url = await cible(form({ ...OK, $ACTION_ID_abc: "1" }));
    expect(url).toContain("fait=deplace");
  });

  it("retour « //hôte » devient « / »", async () => {
    const url = await cible(form({ ...OK, retour: "//evil.example/x" }));
    expect(url).toBe("/?fait=deplace");
    expect(m.revalidate).toHaveBeenCalledWith("/");
  });

  it("refus métier : redirection erreur=, pas de revalidation", async () => {
    m.deplacer.mockResolvedValue({ ok: false, raison: "Choisissez une date à partir de demain" });
    const url = await cible(form(OK));
    expect(url).toContain("erreur=" + encodeURIComponent("Choisissez une date à partir de demain"));
    expect(m.revalidate).not.toHaveBeenCalled();
  });
});
