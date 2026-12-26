/**
 * Lot 5-D7 — écran « origine des ventes » : réservé au super administrateur (aucun nom ni lecture
 * pour les autres), éteint = introuvable, liste à vérifier, et chaque bouton appelle son action.
 */
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const F1 = "11111111-1111-4111-8111-111111111111";
const F2 = "22222222-2222-4222-8222-222222222222";

const h = vi.hoisted(() => ({
  role: "super_admin" as string,
  paliers: true,
  lectures: 0,
  lignes: [] as Record<string, unknown>[],
  journal: [] as Record<string, unknown>[],
  poser: vi.fn(),
  corriger: vi.fn(),
  reprendre: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: h.refresh }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/features/dossier-client/acces", () => ({
  gardeLectureEchanges: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-paliers", () => ({
  challengesPaliersActifs: () => h.paliers,
}));
vi.mock("@/features/apporteurs-reseau/actions-origine-console", () => ({
  poserOrigineVenteAction: (e: unknown) => h.poser(e),
  corrigerOrigineVenteAction: (e: unknown) => h.corriger(e),
  reprendreOriginesAction: () => h.reprendre(),
  listerJourneesEcarteesAction: async () => ({ ok: true, ecartees: [] }),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/lib/prisma", () => {
  const table = (lire: () => unknown[]) => ({
    findMany: async () => {
      h.lectures += 1;
      return lire();
    },
  });
  return {
    prisma: {
      commissionApporteur: table(() => [
        { apporteurId: "a1", factureId: F1, presentationId: "p1" },
        { apporteurId: "a2", factureId: F2, presentationId: null },
      ]),
      factureFormation: table(() => [
        { id: F1, numero: "FAC-1", devisId: "d1", emiseAt: new Date("2099-01-10T10:00:00Z") },
        { id: F2, numero: "FAC-2", devisId: "d2", emiseAt: new Date("2099-01-11T10:00:00Z") },
      ]),
      devis: table(() => [
        { id: "d1", journeeIa: true },
        { id: "d2", journeeIa: true },
      ]),
      venteOrigine: table(() => h.lignes),
      challengeHistorique: table(() => h.journal),
      adminUser: table(() => []),
      presentationEntreprise: table(() => [{ id: "p1", denomination: "Entreprise Fictive" }]),
      apporteurReseau: table(() => [
        { id: "a1", prenom: "Alix", nom: "Exemple" },
        { id: "a2", prenom: "Charlie", nom: "Essai" },
      ]),
      challengeApporteur: table(() => []),
    },
  };
});

import { BoutonReprise, FormulaireOrigine } from "../FormulaireOrigine";
import { lireVentes } from "../lecture";
import Page from "../page";

const rendre = async (sp: Record<string, string> = {}) =>
  render(
    await Page({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve(sp),
    }),
  );

beforeEach(() => {
  h.role = "super_admin";
  h.paliers = true;
  h.lectures = 0;
  h.lignes = [];
  h.journal = [];
  vi.clearAllMocks();
});

describe("accès", () => {
  it.each(["admin", "editor", "reader", "quality_manager"])(
    "le rôle %s ne voit rien et rien n'est lu",
    async (role) => {
      h.role = role;
      const { container } = await rendre();
      expect(screen.getByText(/réservée au super administrateur/)).toBeTruthy();
      expect(container.textContent).not.toMatch(/Alix|Charlie|FAC-/);
      expect(h.lectures).toBe(0);
    },
  );

  it("réglage éteint : page introuvable, rien n'est lu", async () => {
    h.paliers = false;
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.lectures).toBe(0);
  });
});

describe("liste", () => {
  it("chaque vente garde son apporteur et dit pourquoi elle est à vérifier", async () => {
    const ventes = await lireVentes();
    expect(ventes.map((v) => [v.numeros[0], v.apporteurs, v.raisons])).toEqual([
      ["FAC-2", ["Charlie Essai"], ["sans_entreprise"]],
      ["FAC-1", ["Alix Exemple"], ["jamais_confirmee"]],
    ]);
  });

  it("une origine posée par une personne sort des ventes à vérifier ; posée par la reprise, non", async () => {
    h.lignes = [F1, F2].map((factureId) => ({
      factureId,
      origine: "trouvee_par_axion",
      preuve: null,
      motif: null,
      poseePar: null,
      poseeLe: new Date("2099-01-12T10:00:00Z"),
    }));
    h.journal = [
      [F1, "pose"],
      [F2, "reprise"],
    ].map(([objetId, motif]) => ({
      objetId,
      motif,
      avant: null,
      apres: { origine: "trouvee_par_axion" },
      auteur: null,
      creeAt: new Date("2099-01-12T10:00:00Z"),
    }));
    const ventes = await lireVentes();
    expect(ventes.find((v) => v.factureId === F1)!.raisons).toEqual([]);
    expect(ventes.find((v) => v.factureId === F2)!.raisons).toContain("reprise");
  });

  it("une valeur inconnue s'affiche « À vérifier »", async () => {
    h.lignes = [
      {
        factureId: F1,
        origine: "autre",
        preuve: null,
        motif: null,
        poseePar: null,
        poseeLe: new Date(),
      },
    ];
    await rendre({ vue: "toutes" });
    expect(screen.getByText("Valeur enregistrée non reconnue")).toBeTruthy();
    expect(screen.queryByText("autre")).toBeNull();
  });
});

describe("boutons", () => {
  it("enregistrer appelle la pose et affiche le refus du serveur", async () => {
    h.poser.mockResolvedValue({ ok: false, code: "deja_posee", message: "Déjà posée." });
    render(<FormulaireOrigine factureId={F1} posee={false} actuelle={null} journee />);
    await userEvent.selectOptions(screen.getByRole("combobox"), "trouvee_par_axion");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer l'origine" }));
    expect(h.poser).toHaveBeenCalledWith({ factureId: F1, origine: "trouvee_par_axion" });
    expect((await screen.findByRole("alert")).textContent).toBe("Déjà posée.");
  });

  it("corriger exige un motif et ne repropose pas la valeur actuelle", async () => {
    h.corriger.mockResolvedValue({ ok: true });
    render(<FormulaireOrigine factureId={F1} posee actuelle="trouvee_par_axion" journee />);
    expect(screen.queryByRole("option", { name: "Trouvée par Axion-IA.com" })).toBeNull();
    await userEvent.selectOptions(screen.getByRole("combobox"), "trouvee_par_apporteur");
    await userEvent.click(screen.getByRole("button", { name: "Corriger" }));
    expect(h.corriger).not.toHaveBeenCalled();
    await userEvent.type(screen.getByRole("textbox", { name: /Motif/ }), "erreur de saisie");
    await userEvent.click(screen.getByRole("button", { name: "Corriger" }));
    expect(h.corriger).toHaveBeenCalledWith({
      factureId: F1,
      origine: "trouvee_par_apporteur",
      motif: "erreur de saisie",
    });
    expect((await screen.findByRole("status")).textContent).toBe("Origine enregistrée.");
    expect(h.refresh).toHaveBeenCalled();
    expect(screen.getAllByText(/N'écrivez aucun nom/)).toHaveLength(2);
  });

  it("la reprise affiche son bilan", async () => {
    h.reprendre.mockResolvedValue({
      ok: true,
      bilan: { posees: 2, dejaPosees: 1, aVerifier: ["f"] },
    });
    render(<BoutonReprise />);
    await userEvent.click(screen.getByRole("button"));
    expect((await screen.findByRole("status")).textContent).toContain("Factures à vérifier : 1.");
  });
});
