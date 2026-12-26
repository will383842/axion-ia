// Console « Interdits » : réglage éteint = page introuvable ; lecteur et rédacteur n'y lisent rien.

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "admin", lister: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: h.role } }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/features/admin-calendly/interdictions-actions", () => ({
  listerInterdictionsAction: h.lister,
  interdireAdresseAction: vi.fn(),
  leverInterdictionAction: vi.fn(),
  afficherAdresseInterditeAction: vi.fn(),
}));

import Page from "../page";

const rendre = async (sp: { onglet?: string; vue?: string } = {}): Promise<string> =>
  renderToStaticMarkup(
    await resoudre(
      await Page({
        params: Promise.resolve({ adminPrefix: "secret" }),
        searchParams: Promise.resolve(sp),
      }),
    ),
  );

// Les composants serveur asynchrones de la page sont résolus avant le rendu statique.
async function resoudre(noeud: React.ReactNode): Promise<React.ReactElement> {
  const visiter = async (n: unknown): Promise<unknown> => {
    if (Array.isArray(n)) return Promise.all(n.map(visiter));
    if (!n || typeof n !== "object" || !("props" in n)) return n;
    const e = n as React.ReactElement<{ children?: unknown }>;
    if (typeof e.type === "function" && e.type.constructor.name === "AsyncFunction") {
      return visiter(await (e.type as (p: unknown) => Promise<unknown>)(e.props));
    }
    if (e.props.children === undefined) return e;
    return { ...e, props: { ...e.props, children: await visiter(e.props.children) } };
  };
  return (await visiter(noeud)) as React.ReactElement;
}

const ligne = {
  id: "i1",
  adresseMasquee: "x***@exemple.test",
  motif: "Motif inventé",
  creeLe: "2026-01-02T10:00:00.000Z",
  creePar: "Admin",
  leveLe: null,
  levePar: null,
  motifLevee: null,
};

describe("page Interdits", () => {
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    h.role = "admin";
    h.lister.mockReset();
    h.lister.mockResolvedValue({ ok: true, lignes: [ligne], actives: 1, levees: 0 });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("réglage éteint : page introuvable, aucune lecture", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "");
    await expect(rendre()).rejects.toThrow("NOT_FOUND");
    expect(h.lister).not.toHaveBeenCalled();
  });

  it.each(["reader", "editor"])("%s : refus, aucune lecture", async (role) => {
    h.role = role;
    const html = await rendre();
    expect(html).not.toContain("exemple.test");
    expect(h.lister).not.toHaveBeenCalled();
  });

  it("administrateur : la liste des personnes, et le formulaire d'ajout", async () => {
    const html = await rendre();
    expect(html).toContain("x***@exemple.test");
    expect(html).toContain("Interdire une adresse");
  });

  it("le tableau ne fait pas glisser la page, et les blocs sont espacés", async () => {
    const html = await rendre();
    expect(html).toContain('<div class="relative overflow-hidden">');
    expect(html).toContain("mt-[var(--space-admin-4)]");
  });

  it("liste vide : on le dit", async () => {
    h.lister.mockResolvedValue({ ok: true, lignes: [], actives: 0, levees: 0 });
    expect(await rendre()).toContain("Aucune adresse interdite");
  });

  it("lecture refusée ou en panne : la phrase, aucune ligne, aucun formulaire", async () => {
    h.lister.mockResolvedValue({ ok: false, error: "La liste n'a pas pu être lue." });
    const html = await rendre();
    expect(html).toContain("Liste indisponible");
    expect(html).not.toContain("Interdire une adresse");
  });

  it("onglet Entreprises : les règles, sans lecture de personnes", async () => {
    const html = await rendre({ onglet: "entreprises" });
    expect(html).toContain("Aucune liste d&#x27;entreprises");
    expect(html).toContain("Les personnes écartées, et les cas où une entreprise");
    expect(html).toContain("n&#x27;est pas disponible.");
    expect(html).not.toContain("déjà refusée sans liste");
    const [refusees, enregistrees] = [...html.matchAll(/<ul[^>]*>(.*?)<\/ul>/g)].map((m) => m[1]);
    expect(html).toContain("Une déclaration est refusée tout de suite, notamment quand :");
    expect(refusees).toContain("est celle de l&#x27;apporteur");
    expect(refusees).toContain("sa réservation court encore");
    expect(html).toContain("l&#x27;entreprise n&#x27;est pas disponible, quand :");
    expect(enregistrees).toContain("un autre apporteur la suit déjà");
    expect(enregistrees).toContain("Axion-IA.com la suit déjà");
    expect(enregistrees).toContain("30 jours de repos");
    expect(html).toContain("n&#x27;apprend jamais qui suit");
    expect(h.lister).not.toHaveBeenCalled();
  });
});
