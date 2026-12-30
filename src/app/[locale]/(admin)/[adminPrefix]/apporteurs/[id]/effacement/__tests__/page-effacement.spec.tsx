// L'écran « Effacer cet apporteur » : éteint, réservé, l'aperçu d'abord, la confirmation ensuite.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "super_admin", apercu: vi.fn(), numeros: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role, peutEcrire: true }),
}));
vi.mock("@/features/apporteurs-reseau/actions-effacement", () => ({
  effacerApporteurFormAction: "/geste",
  retirerNumerosAnciensFormAction: "/geste",
}));
vi.mock("@/features/apporteurs-reseau/effacement-apercu", () => ({ apercuEffacement: h.apercu }));
vi.mock("@/features/apporteurs-reseau/numeros-anciens", () => ({
  limiteDesNumeros: () => new Date("2026-01-01T00:00:00Z"),
  lireNumerosAnciens: h.numeros,
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurReseau: { findUnique: async () => ({ prenom: "Camille", nom: "Recette" }) } },
}));

import NumerosAnciensPage from "../../../numeros-anciens/page";
import EffacementApporteurPage from "../page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const page = async (sp: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await EffacementApporteurPage({
      params: Promise.resolve({ adminPrefix: "p", id: ID }),
      searchParams: Promise.resolve(sp),
    }),
  );
const numeros = async () =>
  renderToStaticMarkup(
    await NumerosAnciensPage({
      params: Promise.resolve({ adminPrefix: "p" }),
      searchParams: Promise.resolve({}),
    }),
  );

beforeEach(() => {
  h.role = "super_admin";
  vi.stubEnv("APPORTEUR_EFFACEMENT_CONSOLE_ENABLED", "true");
  h.numeros.mockResolvedValue({ nombre: 3, apporteurs: 2, plusAncien: null });
  h.apercu.mockResolvedValue({
    issue: "conserve",
    version: 7,
    dejaEffaceLe: null,
    vide: [{ libelle: "Messages reçus", nombre: 4 }],
    garde: [{ libelle: "Numéro de TVA" }],
    avertissements: ["Son contrat est en cours."],
  });
});

describe("effacer un apporteur : l'écran", () => {
  it("réglage éteint : les deux écrans n'existent pas", async () => {
    vi.stubEnv("APPORTEUR_EFFACEMENT_CONSOLE_ENABLED", "TRUE");
    await expect(page()).rejects.toThrow("404");
    await expect(numeros()).rejects.toThrow("404");
    expect(h.apercu).not.toHaveBeenCalled();
  });

  it("administrateur simple : refus dit, aucun aperçu lu", async () => {
    h.role = "admin";
    h.apercu.mockClear();
    expect(await page()).toContain("réservé au super administrateur");
    expect(h.apercu).not.toHaveBeenCalled();
  });

  it("d'abord l'aperçu, sans bouton d'effacement ; ensuite la confirmation", async () => {
    const un = await page();
    for (const t of ["Messages reçus : 4", "Numéro de TVA", "contrat est en cours", "dix ans"])
      expect(un).toContain(t);
    expect(un).not.toContain("admin-button-danger");
    const deux = await page({ lu: "oui" });
    expect(deux).toContain("Messages reçus : 4");
    expect(deux).toContain("admin-button-danger");
    expect(deux).toContain('name="version" value="7"');
  });

  it("un message d'adresse non scellé n'est jamais affiché", async () => {
    expect(await page({ retour: "Texte fabriqué", sceau: "x" })).not.toContain("Texte fabriqué");
  });

  it("dossier déjà effacé : aucun formulaire", async () => {
    h.apercu.mockResolvedValue({
      ...(await h.apercu()),
      dejaEffaceLe: new Date("2026-12-30T10:00:00Z"),
    });
    const r = await page({ lu: "oui" });
    expect(r).toContain("effacé le 30/12/2026");
    expect(r).not.toContain("<form");
  });
});

describe("numéros vérifiés anciens : l'écran", () => {
  it("proposés à tous les administrateurs, retirés par le super administrateur seul", async () => {
    expect(await numeros()).toContain("Retirer ces numéros");
    h.role = "admin";
    const r = await numeros();
    expect(r).toContain("<strong>3</strong>");
    expect(r).not.toContain("<form");
  });

  it("aucun : rien à faire", async () => {
    h.numeros.mockResolvedValue({ nombre: 0, apporteurs: 0, plusAncien: null });
    expect(await numeros()).toContain("Rien à faire");
  });
});
