// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  etat: { demandee: false } as Record<string, unknown>,
  dossier: { statut: "signe", restreint: false },
  prime: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { challengePrime: { findFirst: h.prime } } }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async (id: string) => ({
    id,
    prenom: "Alex",
    ...h.dossier,
  }),
}));
vi.mock("@/features/apporteurs-reseau/acceptation-reglement", () => ({
  etatAcceptation: async () => h.etat,
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireReglementChallenge: async () => ({ titre: "Essai", reglement: "Texte.", arreteLe: null }),
}));
vi.mock("@/features/apporteurs-reseau/signature", () => ({ etatDeLaPage: () => "signe" }));
vi.mock("@/features/apporteurs-reseau/autofacture-donnees", () => ({
  jourParis: () => "2027-03-02",
}));
vi.mock("../../../EspaceCadre", () => ({
  EspaceCadre: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("../../actions", () => ({ accepterReglementAction: async () => undefined }));

import Page from "./page";

const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const rendre = async (refus?: string) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({
        id: "a1000000-0000-4000-8000-000000000001",
        jeton: "j",
        challengeId: CH,
      }),
      searchParams: Promise.resolve(refus ? { refus } : {}),
    }),
  );

describe("page du règlement : ce que le formulaire envoie", () => {
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
    h.etat = { demandee: true, accepteLe: null, empreinte: "e".repeat(64) };
    h.dossier = { statut: "signe", restreint: false };
    h.prime.mockReset().mockResolvedValue({ id: "p" });
  });

  it("l'empreinte du règlement lu part avec l'accord, la case n'est pas cochée d'avance", async () => {
    const html = await rendre();
    expect(html).toContain(`name="empreinte" value="${"e".repeat(64)}"`);
    expect(html).toContain(`name="challengeId" value="${CH}"`);
    expect(html).toContain('name="accepte"');
    expect(html).not.toContain("checked");
    // L'action renvoie à « #accord » : sans cette ancre, le message est hors de l'écran.
    expect(html).toContain('id="accord"');
  });

  it("règlement changé : la page le dit", async () => {
    expect(await rendre("change")).toContain("Le règlement a changé");
  });

  it("rien n'est demandé, ou déjà accepté : aucun formulaire", async () => {
    h.etat = { demandee: false };
    expect(await rendre("change")).not.toContain("<form");
    h.etat = { demandee: true, accepteLe: new Date(), empreinte: "e" };
    expect(await rendre()).not.toContain("<form");
  });
});

describe("contrat fini : le règlement d'une prime due reste lisible", () => {
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    h.etat = { demandee: true, accepteLe: null, empreinte: "e" };
    h.dossier = { statut: "resilie", restreint: true };
    h.prime.mockReset().mockResolvedValue({ id: "p" });
  });

  it("résilié avec SA prime sur CE challenge : le texte, aucun formulaire", async () => {
    const html = await rendre();
    expect(html).toContain("Texte.");
    expect(html).not.toContain("<form");
    expect(h.prime.mock.calls[0]![0].where).toMatchObject({
      apporteurId: "a1000000-0000-4000-8000-000000000001",
      challengeId: CH,
    });
  });

  it("résilié sans prime, ou retiré, ou réglage des niveaux éteint : 404", async () => {
    h.prime.mockResolvedValue(null);
    await expect(rendre()).rejects.toThrow("404");
    h.prime.mockResolvedValue({ id: "p" });
    h.dossier = { statut: "signe", restreint: true };
    await expect(rendre()).rejects.toThrow("404");
    h.dossier = { statut: "resilie", restreint: true };
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    await expect(rendre()).rejects.toThrow("404");
  });
});
