// Console « Chez les apporteurs » : lecture seule, noms réservés aux administrateurs.

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "admin",
  retires: new Set<string>(),
  apporteurs: vi.fn(),
  codes: vi.fn(),
  membres: vi.fn(),
  visites: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: h.role } }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: vi.fn(),
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => v?.replace(/^chiffre:/, "") || null,
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({ idsRetires: async () => h.retires }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findMany: h.apporteurs },
    apporteurCarteCode: { findMany: h.codes },
    teamMember: { findMany: h.membres },
    apporteurConnexion: { groupBy: h.visites },
  },
}));

import Page from "../page";

const rendre = async (): Promise<string> =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "secret" }),
      searchParams: Promise.resolve({}),
    }),
  );

const absente = Object.assign(new Error("table"), { code: "P2021" });

describe("page Chez les apporteurs", () => {
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    h.role = "admin";
    h.retires = new Set();
    for (const f of [h.apporteurs, h.codes, h.membres, h.visites]) f.mockReset();
    h.apporteurs.mockResolvedValue([
      { id: "a1", prenom: "chiffre:Alix", nom: "chiffre:Inventé" },
      { id: "a2", prenom: "chiffre:Bruno", nom: "chiffre:Fictif" },
    ]);
    h.codes.mockResolvedValue([]);
    h.membres.mockResolvedValue([{ apporteurReseauId: "a2", photoEtat: "validee" }]);
    h.visites.mockResolvedValue([]);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("réglage éteint : page introuvable, aucune lecture", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "");
    await expect(rendre()).rejects.toThrow("NOT_FOUND");
    expect(h.apporteurs).not.toHaveBeenCalled();
  });

  it.each(["reader", "editor", "secretaire", "responsable_qualite"])(
    "%s : refus, aucune lecture, aucun nom",
    async (role) => {
      h.role = role;
      expect(await rendre()).not.toContain("Alix");
      expect(h.apporteurs).not.toHaveBeenCalled();
    },
  );

  it("deux apporteurs : chacun sa ligne, son lien et sa photo", async () => {
    const lignes = (await rendre()).split("<tr>").slice(2);
    expect(lignes).toHaveLength(2);
    expect(lignes[0]).toContain("Alix Inventé");
    expect(lignes[0]).toContain("Pas de photo");
    expect(lignes[0]).toContain("/apporteurs/a1/espace");
    expect(lignes[0]).not.toContain("a2");
    expect(lignes[1]).toContain("Bruno Fictif");
    expect(lignes[1]).toContain("Photo validée");
  });

  it("les noms chiffrés en base sont lisibles à l'écran", async () => {
    const html = await rendre();
    expect(html).toContain("Alix Inventé");
    expect(html).not.toContain("chiffre:");
  });

  it("nom impossible à lire : la ligne et son lien restent nommés", async () => {
    h.apporteurs.mockResolvedValue([{ id: "a1", prenom: "chiffre:", nom: "chiffre:" }]);
    const html = await rendre();
    expect(html).toContain("Nom illisible");
    expect(html).toMatch(/de (<!-- -->)?Nom illisible/);
  });

  it("le tableau défile dans sa zone, au doigt comme au clavier", async () => {
    expect(await rendre()).toContain(
      '<div class="admin-table-cartes relative mt-[var(--space-admin-4)] overflow-x-auto" tabindex="0" role="region" aria-label="Apporteurs signés">',
    );
  });

  it("les fiches retirées du réseau sont écartées de la lecture", async () => {
    h.retires = new Set(["a9"]);
    await rendre();
    expect(h.apporteurs.mock.calls[0]?.[0].where.id).toEqual({ notIn: ["a9"] });
  });

  it("aucun signé : on le dit", async () => {
    h.apporteurs.mockResolvedValue([]);
    expect(await rendre()).toContain("Aucun apporteur signé");
  });

  it("table absente : la liste se dit indisponible", async () => {
    h.apporteurs.mockRejectedValue(absente);
    expect(await rendre()).toContain("pas disponible");
  });

  it("colonne sans table : la page le dit et reste servie", async () => {
    h.codes.mockRejectedValue(absente);
    const html = await rendre();
    expect(html).toContain("pas encore disponibles");
    expect(html).toContain("Alix");
  });
});
