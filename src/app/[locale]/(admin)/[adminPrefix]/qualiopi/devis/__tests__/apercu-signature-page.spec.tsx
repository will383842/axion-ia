/**
 * Aperçu admin de la page de signature : lecture seule, garde, bandeau, bouton désactivé.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  garde: { autorise: true, role: "admin", peutEcrire: true } as Record<string, unknown>,
  devis: null as Record<string, unknown> | null,
  ecritures: [] as string[],
}));

const NOW = new Date("2030-01-01T00:00:00Z");
const ID = "11111111-1111-4111-8111-111111111111";
const photo = {
  lignes: [{ designation: "Atelier IA", quantite: 2, prixUnitaireHtCents: 50000 }],
  regimeTva: "assujetti",
  tauxTvaStandardPercent: 20,
  client: { raisonSociale: "Client fictif" },
};

function espion(nom: string) {
  return (..._a: unknown[]) => {
    etat.ecritures.push(nom);
    return Promise.resolve(null);
  };
}

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/server/auth/garde-page", () => ({ gardePage: () => Promise.resolve(etat.garde) }));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: (_t, modele: string) =>
        new Proxy(
          {},
          {
            get: (_m, op: string) =>
              op === "findUnique" ? () => Promise.resolve(etat.devis) : espion(`${modele}.${op}`),
          },
        ),
    },
  ),
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: () =>
    Promise.resolve({ raisonSociale: "AXION IA SAS", email: "contact@exemple.fr", qualiopi: "" }),
}));
vi.mock("@/server/qualiopi/documents/donnees-pdf-devis", () => ({
  SELECT_DEVIS_POUR_PDF: {},
  OffreDevisInvalideError: class extends Error {},
  lireContextePdfDevis: () =>
    Promise.resolve({
      identite: {},
      regimeTva: "assujetti",
      tauxStandard: 20,
      certificationObtenue: false,
      formulesActives: false,
    }),
  donneesPdfDevis: () => photo,
}));
vi.mock("@/server/qualiopi/devis/interrupteur-formules", () => ({
  formulesActives: () => Promise.resolve(false),
}));

import Page from "../[id]/apercu-signature/page";

const base = {
  id: ID,
  numero: "AXI-DEV-2030-001",
  clientId: "c1",
  dateValidite: NOW,
  documentGenereId: null,
  documentGenere: null,
  offre: null,
  client: { raisonSociale: "Client fictif" },
};

async function rendre() {
  const ui = await Page({
    params: Promise.resolve({ locale: "fr", adminPrefix: "admin", id: ID }),
  });
  return render(ui);
}

beforeEach(() => {
  etat.garde = { autorise: true, role: "admin", peutEcrire: true };
  etat.devis = { ...base, statut: "brouillon" };
  etat.ecritures = [];
});
afterEach(cleanup);

describe("aperçu admin de la signature", () => {
  it("affiche le bandeau, la page du client et un bouton Signer désactivé", async () => {
    await rendre();
    expect(screen.getByTestId("bandeau-apercu").textContent).toContain(
      "APERÇU : rien n'est enregistré ni envoyé",
    );
    expect(screen.getByText("Atelier IA")).toBeTruthy();
    const bouton = screen.getByRole("button", { name: /Signer le devis/ }) as HTMLButtonElement;
    expect(bouton.disabled).toBe(true);
  });

  it("brouillon : le PDF pointe la route d'aperçu existante", async () => {
    await rendre();
    const lien = screen
      .getAllByRole("link")
      .find((a) => a.getAttribute("href")?.includes("/apercu"));
    expect(lien?.getAttribute("href")).toBe(`/api/qualiopi/devis/${ID}/apercu`);
  });

  it("n'appelle aucune écriture Prisma", async () => {
    await rendre();
    expect(etat.ecritures).toEqual([]);
  });

  it("garde : accès refusé = aucune lecture du devis", async () => {
    etat.garde = { autorise: false, motif: "role_insuffisant" };
    etat.devis = null;
    await rendre();
    expect(screen.queryByTestId("bandeau-apercu")).toBeNull();
    expect(etat.ecritures).toEqual([]);
  });

  it("devis inconnu : 404", async () => {
    etat.devis = null;
    await expect(rendre()).rejects.toThrow("NOT_FOUND");
  });
});
