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
  challenges: [] as Record<string, unknown>[],
  devis: [] as Record<string, unknown>[],
  commissions: [] as Record<string, unknown>[],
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
      commissionApporteur: table(() => h.commissions),
      factureFormation: table(() => [
        { id: F1, numero: "FAC-1", devisId: "d1", emiseAt: new Date("2099-01-10T10:00:00Z") },
        { id: F2, numero: "FAC-2", devisId: "d2", emiseAt: new Date("2099-01-11T10:00:00Z") },
      ]),
      devis: table(() => h.devis),
      venteOrigine: table(() => h.lignes),
      challengeHistorique: table(() => h.journal),
      adminUser: table(() => []),
      presentationEntreprise: table(() => [{ id: "p1", denomination: "Entreprise Fictive" }]),
      apporteurReseau: table(() => [
        { id: "a1", prenom: "Alix", nom: "Exemple" },
        { id: "a2", prenom: "Charlie", nom: "Essai" },
      ]),
      challengeApporteur: table(() => h.challenges),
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
  h.challenges = [];
  h.devis = [
    { id: "d1", journeeIa: true },
    { id: "d2", journeeIa: true },
  ];
  h.commissions = [
    { apporteurId: "a1", factureId: F1, presentationId: "p1" },
    { apporteurId: "a2", factureId: F2, presentationId: null },
  ];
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

const ligne = (factureId: string, origine: string) => ({
  factureId,
  origine,
  preuve: null,
  motif: null,
  poseePar: null,
  poseeLe: new Date("2099-01-12T10:00:00Z"),
});
const entree = (
  objetId: string,
  motif: string,
  avant: string | null,
  apres: string,
  le: string,
) => ({
  objetId,
  motif,
  avant: avant ? { origine: avant } : null,
  apres: { origine: apres },
  auteur: null,
  creeAt: new Date(`${le}T10:00:00Z`),
});
const vente = async (id: string) => (await lireVentes()).find((v) => v.factureId === id)!;

describe("motifs de la correction de 5-C1", () => {
  it("écrite par la reprise : à confirmer ; confirmée par une correction de même valeur", async () => {
    h.lignes = [ligne(F1, "trouvee_par_apporteur")];
    h.journal = [entree(F1, "reprise", null, "trouvee_par_apporteur", "2099-01-12")];
    expect(await vente(F1)).toMatchObject({ confirmable: true, raisons: ["reprise"] });
    h.journal.push(
      entree(F1, "correction", "trouvee_par_apporteur", "trouvee_par_apporteur", "2099-01-13"),
    );
    expect(await vente(F1)).toMatchObject({ confirmable: false, raisons: [] });
    await rendre({ vue: "toutes" });
    expect(screen.getByText(/Confirmée par/)).toBeTruthy();
  });

  it("deuxième commande d'une entreprise déclarée : à vérifier, Journée ou non", async () => {
    h.devis = [
      { id: "d1", journeeIa: true },
      { id: "d2", journeeIa: false, lignes: [] },
    ];
    h.commissions = [F1, F2].map((factureId) => ({
      apporteurId: "a1",
      factureId,
      presentationId: "p1",
    }));
    expect((await vente(F2)).raisons).toContain("deuxieme_commande");
  });

  it("Journée dans les lignes sans la case du devis, ou lignes illisibles", async () => {
    h.devis = [
      { id: "d1", journeeIa: false, lignes: [{ designation: "Journée IA", quantite: 1 }] },
      { id: "d2", journeeIa: false, lignes: "?" },
    ];
    const lues = await lireVentes();
    const raisons = (id: string) => lues.find((v) => v.factureId === id)!.raisons;
    expect(raisons(F1)).toContain("case_non_cochee");
    expect(raisons(F2)).toContain("lignes_illisibles");
  });

  it("vente rendue après la création des primes : l'écran le dit et le garde", async () => {
    h.challenges = [
      {
        id: F1,
        titre: "Essai",
        statut: "publie",
        debutLe: new Date("2020-01-01"),
        finLe: new Date("2020-01-31"),
        paiementJusquAu: null,
        archiveAt: null,
        reglement: "Une Journée trouvée par Axion-IA.com ne compte pas.",
      },
    ];
    h.commissions = [{ apporteurId: "a1", factureId: F1, presentationId: "p1" }];
    h.lignes = [ligne(F1, "trouvee_par_apporteur")];
    h.journal = [
      entree(F1, "correction", "trouvee_par_axion", "trouvee_par_apporteur", "2020-06-01"),
    ];
    // La facture de l'essai date de 2099 : hors de la période, aucune alerte.
    expect((await vente(F1)).primeAVerifier).toBe(false);
    h.challenges[0]!["debutLe"] = new Date("2020-01-01");
    h.challenges[0]!["finLe"] = new Date("2099-01-31");
    expect((await vente(F1)).primeAVerifier).toBe(false); // création pas finie
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2100-06-01T10:00:00Z"));
    h.journal = [
      entree(F1, "correction", "trouvee_par_axion", "trouvee_par_apporteur", "2100-05-01"),
    ];
    await rendre();
    expect(screen.getByRole("status").textContent).toContain("vérifiez si une prime est due");
    expect(screen.getByRole("status").textContent).toContain("FAC-1");
    vi.useRealTimers();
  });
});

describe("boutons", () => {
  it("confirmer renvoie la même origine avec un motif", async () => {
    h.corriger.mockResolvedValue({ ok: false, code: "periode_constatee", message: "Refusé." });
    render(
      <FormulaireOrigine
        factureId={F1}
        posee
        actuelle="trouvee_par_apporteur"
        confirmable
        journee
      />,
    );
    await userEvent.selectOptions(screen.getByRole("combobox"), "trouvee_par_apporteur");
    await userEvent.type(screen.getByRole("textbox", { name: /Motif/ }), "vérifié");
    await userEvent.click(screen.getByRole("button", { name: "Confirmer" }));
    expect(h.corriger).toHaveBeenCalledWith({
      factureId: F1,
      origine: "trouvee_par_apporteur",
      motif: "vérifié",
    });
    expect((await screen.findByRole("alert")).textContent).toBe("Refusé.");
  });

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
    expect((await screen.findByRole("status")).textContent).toContain("Commandes à vérifier : 1.");
  });
});
