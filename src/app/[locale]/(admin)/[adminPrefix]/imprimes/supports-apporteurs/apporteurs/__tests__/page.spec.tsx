import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
const horsConsole = vi.fn();
vi.mock("@/server/auth/garde-route-console", () => ({
  refuserSiHorsConsole: (p: unknown) => horsConsole(p),
}));

const apporteurs = vi.fn();
const codes = vi.fn();
const membres = vi.fn();
const visites = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findMany: (a: unknown) => apporteurs(a) },
    apporteurCarteCode: { findMany: (a: unknown) => codes(a) },
    teamMember: { findMany: (a: unknown) => membres(a) },
    apporteurConnexion: { groupBy: (a: unknown) => visites(a) },
  },
}));

import { renderToStaticMarkup } from "react-dom/server";

import Page, { metadata } from "../page";

const props = (page?: string) => ({
  params: Promise.resolve({ locale: "fr", adminPrefix: "admin-x" }),
  searchParams: Promise.resolve(page ? { page } : {}),
});
const p2021 = () => Object.assign(new Error("table absente"), { code: "P2021" });
const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  for (const f of [auth, horsConsole, apporteurs, codes, membres, visites]) f.mockReset();
  horsConsole.mockResolvedValue(null);
  auth.mockResolvedValue({ user: { id: "u1", role: "admin" } });
  apporteurs.mockResolvedValue([{ id: ID, prenom: "Léa", nom: "Dupont" }]);
  codes.mockResolvedValue([
    { apporteurId: ID, creeLe: new Date("2026-12-01T10:00:00Z"), desactiveLe: null },
  ]);
  membres.mockResolvedValue([{ apporteurReseauId: ID, photoEtat: "a_valider" }]);
  visites.mockResolvedValue([{ apporteurId: ID, _max: { debutAt: new Date("2026-12-10T10:00:00Z") } }]);
});

describe("page /imprimes/supports-apporteurs/apporteurs", () => {
  it("refuse hors console (404)", async () => {
    horsConsole.mockResolvedValue({ status: 404 });
    await expect(Page(props())).rejects.toThrow("NOT_FOUND");
    expect(apporteurs).not.toHaveBeenCalled();
  });

  it("renvoie vers la connexion sans session", async () => {
    auth.mockResolvedValue(null);
    await expect(Page(props())).rejects.toThrow("REDIRECT:/fr/admin-x/login");
  });

  it("refuse un rôle sans le droit de voir l'espace, sans lire la base", async () => {
    auth.mockResolvedValue({ user: { id: "u2", role: "reader" } });
    await expect(Page(props())).rejects.toThrow("NOT_FOUND");
    expect(apporteurs).not.toHaveBeenCalled();
  });

  it("affiche états en texte, lien espace, bandeau honnête, aucune image", async () => {
    const html = renderToStaticMarkup(await Page(props()));
    expect(html).toContain("On ne suit pas encore quelle fiche a été téléchargée.");
    expect(html).toContain("Photo à valider");
    expect(html).toContain(`/fr/admin-x/apporteurs/${ID}/espace`);
    expect(html).toContain("Voir son espace");
    expect(html).toContain("01/12/2026");
    expect(html).toContain("10/12/2026");
    expect(html).not.toMatch(/<img|<picture|<svg|background-image|<canvas/i);
  });

  it("montre le nom complet avec voitPii (admin)", async () => {
    const html = renderToStaticMarkup(await Page(props()));
    expect(html).toContain("Léa Dupont");
  });

  it("masque le nom de famille sans voitPii (prénom + initiale)", async () => {
    vi.resetModules();
    vi.doMock("@/server/auth/habilitations", async (orig) => ({
      ...((await orig()) as object),
      peutOuvrirDossierApporteur: () => false,
    }));
    const { default: PageSansPii } = await import("../page");
    const html = renderToStaticMarkup(await PageSansPii(props()));
    expect(html).toContain("Léa D.");
    expect(html).not.toContain("Dupont");
    vi.doUnmock("@/server/auth/habilitations");
  });

  it("liste vide : message clair, pas de tableau", async () => {
    apporteurs.mockResolvedValue([]);
    const html = renderToStaticMarkup(await Page(props()));
    expect(html).toContain("Aucun apporteur signé pour le moment.");
    expect(html).not.toContain("<table");
    expect(codes).not.toHaveBeenCalled();
  });

  it("page au-delà de la dernière : « Cette page est vide » + lien page 1", async () => {
    apporteurs.mockResolvedValue([]);
    const html = renderToStaticMarkup(await Page(props("5")));
    expect(html).toContain("Cette page est vide.");
    expect(html).toContain("?page=1");
    expect(html).not.toContain("Aucun apporteur signé");
  });

  it("colonne QR : « Code du QR créé le »", async () => {
    const html = renderToStaticMarkup(await Page(props()));
    expect(html).toContain("Code du QR créé le");
    expect(html).not.toContain("Premier support");
  });

  it("table principale absente (P2021) : message, pas d'erreur", async () => {
    apporteurs.mockRejectedValue(p2021());
    const html = renderToStaticMarkup(await Page(props()));
    expect(html).toContain("n&#x27;est pas disponible");
  });

  it("table secondaire absente (P2021) : tiret à la place, la liste reste", async () => {
    membres.mockRejectedValue(p2021());
    const html = renderToStaticMarkup(await Page(props()));
    expect(html).toContain("Léa");
    expect(html).not.toContain("Photo à valider");
    expect(html).toContain("ne sont pas encore disponibles");
  });

  it("autre erreur de base : remontée, pas avalée", async () => {
    codes.mockRejectedValue(new Error("boom"));
    await expect(Page(props())).rejects.toThrow("boom");
  });

  it("requêtes bornées : 50 + 1 lignes, page 2 saute 50 ; ne lit que les signés non neutralisés", async () => {
    await Page(props("2"));
    expect(apporteurs).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 51,
        skip: 50,
        where: { statut: "signe", effaceLe: null },
      }),
    );
    expect(visites.mock.calls[0]?.[0]).toMatchObject({
      where: { evenement: "ouverture", automatique: false },
    });
  });

  it("n'est pas indexée", () => {
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
  });
});
