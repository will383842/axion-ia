/**
 * Aperçu admin de la page de signature : lecture seule, garde, bandeau, bouton désactivé.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  garde: { autorise: true, role: "admin", peutEcrire: true } as Record<string, unknown>,
  devis: null as Record<string, unknown> | null,
  ecritures: [] as string[],
  formules: false,
  role: "admin",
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
  formulesActives: () => Promise.resolve(etat.formules),
}));

vi.mock("@/server/qualiopi/documents/acces-piece", () => ({
  peutOuvrirPiecePdf: (role: string) => role !== "reader",
}));
vi.mock("@/server/actions/qualiopi/piece-signature", () => ({
  signerAction: espion("signerAction"),
  apercuAction: espion("apercuAction"),
}));

import { sha256Offre } from "@/server/qualiopi/devis/offre-calculs";
import { offreFictive } from "@/server/qualiopi/devis/offre-fixtures.spec-util";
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
  etat.formules = false;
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

  it("devis émis : photo figée de la pièce, PDF du devis émis", async () => {
    etat.devis = {
      ...base,
      statut: "envoye",
      documentGenereId: "d1",
      documentGenere: {
        numero: "AXI-DOC-2030-001",
        metadata: {
          renderData: {
            data: { ...photo, lignes: [{ ...photo.lignes[0], designation: "Ligne figée" }] },
          },
        },
      },
    };
    await rendre();
    expect(screen.getByText("Ligne figée")).toBeTruthy();
    expect(screen.getByTestId("statut-apercu").textContent).toContain("devis signable");
  });

  it("statut accepté / expiré / refusé affiché dans le bandeau", async () => {
    for (const [statut, texte] of [
      ["accepte", "déjà accepté"],
      ["expire", "lien expiré"],
      ["refuse", "refusé"],
    ] as const) {
      etat.devis = {
        ...base,
        statut,
        documentGenere: { numero: "AXI-DOC-2030-003", metadata: { renderData: { data: photo } } },
      };
      await rendre();
      expect(screen.getByTestId("bandeau-apercu").textContent).toContain(
        `Le client verrait : ${texte}`,
      );
      cleanup();
    }
  });

  it("rôle reader : aucun lien PDF", async () => {
    etat.garde = { autorise: true, role: "reader", peutEcrire: false };
    await rendre();
    expect(
      screen.queryAllByRole("link").some((a) => a.getAttribute("href")?.includes("/apercu")),
    ).toBe(false);
  });

  it("devis à formules : bloc code rendu et désactivé ; empreinte divergente = offre modifiée", async () => {
    etat.formules = true;
    const offre = offreFictive();
    etat.devis = {
      ...base,
      statut: "envoye",
      dateValidite: new Date("2099-01-01T00:00:00Z"),
      documentGenere: { numero: "AXI-DOC-2030-002", metadata: { renderData: { data: photo } } },
      offre,
      offreSha256: sha256Offre(offre),
    };
    await rendre();
    expect(screen.getByLabelText("Code reçu par e-mail")).toBeTruthy();
    expect((screen.getByLabelText("Code reçu par e-mail") as HTMLInputElement).disabled).toBe(true);
    const envoi = screen.getByRole("button", { name: /code/i }) as HTMLButtonElement;
    expect(envoi.disabled).toBe(true);
    fireEvent.click(envoi);
    expect(etat.ecritures).toEqual([]);
    expect(screen.getByTestId("statut-apercu").textContent).toContain("devis signable");
    cleanup();

    etat.devis = { ...(etat.devis as object), offreSha256: "0".repeat(64) };
    await rendre();
    expect(screen.getByTestId("statut-apercu").textContent).toContain("offre modifiée");
  });

  it("clic sur le bouton désactivé : aucune action appelée", async () => {
    await rendre();
    fireEvent.click(screen.getByRole("button", { name: /Signer le devis/ }));
    expect(etat.ecritures).toEqual([]);
  });
});
