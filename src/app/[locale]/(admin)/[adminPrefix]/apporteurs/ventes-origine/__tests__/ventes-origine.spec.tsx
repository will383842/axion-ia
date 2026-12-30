/**
 * Lot 5-D7 — écran « origine des ventes » : réservé au super administrateur (aucun nom ni lecture
 * pour les autres), éteint = introuvable, liste à vérifier, et chaque bouton appelle son action.
 */
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
  acomptes: [] as Record<string, unknown>[],
  primes: [] as Record<string, unknown>[],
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
  const PAYEE = { statut: "payee", avoirDeId: null, montantHtCents: 100 };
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
        {
          id: F1,
          numero: "FAC-1",
          devisId: "d1",
          ...PAYEE,
          emiseAt: new Date("2099-01-10T10:00:00Z"),
        },
        {
          id: F2,
          numero: "FAC-2",
          devisId: "d2",
          ...PAYEE,
          emiseAt: new Date("2099-01-11T10:00:00Z"),
        },
        ...h.acomptes.map((a) => ({ ...PAYEE, ...a })),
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
      challengePrime: {
        findMany: async (a: { where: { statut: { in: string[] } } }) => {
          h.lectures += 1;
          return h.primes.filter((p) =>
            a.where.statut.in.includes(String(p["statut"] ?? "validee")),
          );
        },
      },
    },
  };
});

import { BoutonReprise, FormulaireOrigine, ZoneVentes } from "../FormulaireOrigine";
import { compterVentesSansOrigineDite } from "@/server/admin/apporteurs-files-oubliees";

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
  h.acomptes = [];
  h.primes = [];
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

// Le nombre de « À traiter » et du menu, sans lire l'écran : le même que la liste, dans chaque cas.
afterEach(async () => {
  const attendu = (await lireVentes()).filter((v) => v.raisons.length > 0).length;
  expect(await compterVentesSansOrigineDite()).toBe(attendu);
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

describe("la date de la commande est celle du constat", () => {
  const acompte = (devisId: string, le: string) => ({
    id: "33333333-3333-4333-8333-333333333333",
    numero: "FAC-0",
    devisId,
    emiseAt: new Date(`${le}T10:00:00Z`),
  });
  const rendue = () => {
    h.challenges = [
      {
        id: "ch",
        statut: "publie",
        debutLe: new Date("2020-01-01"),
        finLe: new Date("2020-01-31"),
        paiementJusquAu: null,
        archiveAt: null,
        reglement: "Une Journée trouvée par Axion-IA.com ne compte pas.",
      },
    ];
    h.lignes = [ligne(F1, "trouvee_par_apporteur")];
    h.journal = [
      entree(F1, "correction", "trouvee_par_axion", "trouvee_par_apporteur", "2020-06-01"),
    ];
  };

  it("acompte dans la période, solde (qui porte la commission) après : l'alerte est là", async () => {
    rendue();
    h.acomptes = [acompte("d1", "2020-01-20")];
    expect(await vente(F1)).toMatchObject({ jour: "2020-01-20", primeAVerifier: true });
  });

  it("vente déjà comptée par une prime : plus d'alerte ; prime refusée : l'alerte reste", async () => {
    rendue();
    h.acomptes = [acompte("d1", "2020-01-20")];
    h.primes = [{ challengeId: "ch", preuves: [{ factureId: F1 }] }];
    expect((await vente(F1)).primeAVerifier).toBe(false);
    h.primes = [{ challengeId: "autre", preuves: [{ factureId: F1 }] }];
    expect((await vente(F1)).primeAVerifier).toBe(true);
    h.primes = [{ challengeId: "ch", statut: "refusee", preuves: [{ factureId: F1 }] }];
    expect((await vente(F1)).primeAVerifier).toBe(true);
  });

  it("acompte non payé, rendu par avoir : il ne fixe pas la date", async () => {
    const a = { ...acompte("d1", "2020-01-20"), statut: "emise" };
    const avoir = { id: "44444444-4444-4444-8444-444444444444", numero: "AV-1", devisId: null };
    h.acomptes = [a];
    expect((await vente(F1)).jour).toBe("2020-01-20");
    h.acomptes = [a, { ...avoir, statut: "emise", avoirDeId: a.id, montantHtCents: -100 }];
    expect((await vente(F1)).jour).toBe("2099-01-10");
  });

  it("la première commande est celle du premier acompte, pas du premier solde", async () => {
    h.commissions = [F1, F2].map((factureId) => ({
      apporteurId: "a1",
      factureId,
      presentationId: "p1",
    }));
    h.acomptes = [acompte("d2", "2098-12-01")];
    expect((await vente(F1)).raisons).toContain("deuxieme_commande");
    expect((await vente(F2)).raisons).not.toContain("deuxieme_commande");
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
      attendue: "trouvee_par_apporteur",
    });
    expect((await screen.findByRole("alert")).textContent).toBe("Refusé.");
  });

  it("enregistrer appelle la pose et affiche le refus du serveur", async () => {
    h.poser.mockResolvedValue({ ok: false, code: "deja_posee", message: "Déjà posée." });
    render(
      <ZoneVentes>
        <FormulaireOrigine factureId={F1} posee={false} actuelle={null} journee />
      </ZoneVentes>,
    );
    await userEvent.selectOptions(screen.getByRole("combobox"), "trouvee_par_axion");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer l'origine" }));
    expect(h.poser).toHaveBeenCalledWith({ factureId: F1, origine: "trouvee_par_axion" });
    expect((await screen.findByRole("alert")).textContent).toBe("Déjà posée.");
    expect(h.refresh).toHaveBeenCalled(); // écran périmé : la vente est relue
  });

  it("corriger exige un motif et ne repropose pas la valeur actuelle", async () => {
    h.corriger.mockResolvedValue({ ok: true });
    render(
      <ZoneVentes>
        <FormulaireOrigine factureId={F1} posee actuelle="trouvee_par_axion" journee />
      </ZoneVentes>,
    );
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
      attendue: "trouvee_par_axion",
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

describe("formation déclarée par l'apporteur", () => {
  it("sans origine : en tête des ventes à vérifier, avec la mention", async () => {
    h.devis = [
      { id: "d1", journeeIa: false, lignes: [{ designation: "Formation équipe", quantite: 1 }] },
      { id: "d2", journeeIa: true },
    ];
    h.commissions = [
      { apporteurId: "a1", factureId: F1, presentationId: "p1", activite: "formation" },
      { apporteurId: "a2", factureId: F2, presentationId: null, activite: "formation" },
    ];
    const ventes = await lireVentes();
    expect(ventes.map((v) => v.numeros[0])).toEqual(["FAC-1", "FAC-2"]);
    expect(ventes[0]!.raisons).toContain("formation_declaree");
    await rendre();
    expect(screen.getByText(/Formation déclarée par l'apporteur/)).toBeTruthy();
  });
});

describe("ce que l'écran envoie et dit", () => {
  it("activité à classer, vente déclarée : en tête, avec la mention", async () => {
    h.devis = [
      { id: "d1", journeeIa: false, lignes: [{ designation: "Prestation", quantite: 1 }] },
      { id: "d2", journeeIa: true },
    ];
    h.commissions = [
      { apporteurId: "a1", factureId: F1, presentationId: "p1", activite: "inconnue" },
      { apporteurId: "a2", factureId: F2, presentationId: null, activite: "formation" },
    ];
    expect((await lireVentes())[0]!.raisons).toContain("activite_a_classer");
  });

  it("la correction dit combien d'écritures la personne a vues", async () => {
    h.corriger.mockResolvedValue({ ok: true });
    h.commissions = [{ apporteurId: "a1", factureId: F1, presentationId: "p1" }];
    h.lignes = [ligne(F1, "trouvee_par_apporteur")];
    h.journal = [entree(F1, "reprise", null, "trouvee_par_apporteur", "2099-02-01")];
    await rendre();
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Origine" }),
      "trouvee_par_axion",
    );
    await userEvent.type(screen.getByLabelText(/Motif/), "vérifié");
    await userEvent.click(screen.getByRole("button", { name: "Corriger" }));
    expect(h.corriger).toHaveBeenCalledWith(expect.objectContaining({ ecrituresVues: 1 }));
  });
});

describe("règles gardées une à une", () => {
  const challenge = (reglement: string) => ({
    id: "ch",
    statut: "publie",
    debutLe: new Date("2020-01-01"),
    finLe: new Date("2020-01-31"),
    paiementJusquAu: null,
    archiveAt: null,
    reglement,
  });
  const ECARTE = "Une Journée trouvée par Axion-IA.com ne compte pas.";
  const rendueLe = (le: string, reglement = ECARTE) => {
    h.challenges = [challenge(reglement)];
    h.commissions = [{ apporteurId: "a1", factureId: F1, presentationId: "p1" }];
    h.acomptes = [
      {
        id: "33333333-3333-4333-8333-333333333333",
        numero: "FAC-0",
        devisId: "d1",
        emiseAt: new Date("2020-01-20T10:00:00Z"),
      },
    ];
    h.lignes = [ligne(F1, "trouvee_par_apporteur")];
    h.journal = [entree(F1, "correction", "trouvee_par_axion", "trouvee_par_apporteur", le)];
  };

  it("une commande = un devis : deux factures à commission ne font qu'une vente", async () => {
    h.devis = [{ id: "d1", journeeIa: true }];
    h.acomptes = [
      {
        id: "33333333-3333-4333-8333-333333333333",
        numero: "FAC-0",
        devisId: "d1",
        emiseAt: new Date("2099-01-01T10:00:00Z"),
      },
    ];
    h.commissions = [F1, "33333333-3333-4333-8333-333333333333"].map((factureId) => ({
      apporteurId: "a1",
      factureId,
      presentationId: "p1",
    }));
    const ventes = await lireVentes();
    expect(ventes).toHaveLength(1);
    expect(ventes[0]!.numeros).toEqual(["FAC-0", "FAC-1"]);
  });

  it("la ligne qui écarte l'emporte sur les autres lignes de la commande", async () => {
    h.devis = [{ id: "d1", journeeIa: true }];
    h.acomptes = [
      {
        id: "33333333-3333-4333-8333-333333333333",
        numero: "FAC-0",
        devisId: "d1",
        emiseAt: new Date("2099-01-01T10:00:00Z"),
      },
    ];
    h.commissions = [{ apporteurId: "a1", factureId: F1, presentationId: "p1" }];
    h.lignes = [
      ligne("33333333-3333-4333-8333-333333333333", "trouvee_par_apporteur"),
      ligne(F1, "trouvee_par_axion"),
    ];
    expect(await vente(F1)).toMatchObject({ origine: "trouvee_par_axion", uniforme: false });
  });

  it("pas d'alerte si le règlement n'écarte pas ces ventes", async () => {
    rendueLe("2020-06-01");
    expect((await vente(F1)).primeAVerifier).toBe(true);
    rendueLe("2020-06-01", "Toutes les Journées comptent.");
    expect((await vente(F1)).primeAVerifier).toBe(false);
  });

  it("pas d'alerte si la vente a été rendue avant la fin de la création des primes", async () => {
    rendueLe("2020-01-25");
    expect((await vente(F1)).primeAVerifier).toBe(false);
  });
});

describe("le message reste lisible", () => {
  it("la carte remontée après l'écriture n'emporte pas le message, qui reçoit le clavier", async () => {
    h.corriger.mockResolvedValue({ ok: true });
    const carte = (n: number) => (
      <ZoneVentes>
        <FormulaireOrigine key={n} factureId={F1} posee actuelle="trouvee_par_axion" journee />
      </ZoneVentes>
    );
    const { rerender } = render(carte(1));
    await userEvent.selectOptions(screen.getByRole("combobox"), "trouvee_par_apporteur");
    await userEvent.type(screen.getByLabelText(/Motif/), "erreur de saisie");
    await userEvent.click(screen.getByRole("button", { name: "Corriger" }));
    await screen.findByRole("status");
    rerender(carte(2));
    expect(screen.getByRole("status").textContent).toBe("Origine enregistrée.");
    expect(document.activeElement?.contains(screen.getByRole("status"))).toBe(true);
  });

  it("geste d'une personne dont le compte est supprimé : pas « Passage automatique »", async () => {
    h.lignes = [
      { ...ligne(F1, "trouvee_par_axion"), poseePar: "55555555-5555-4555-8555-555555555555" },
    ];
    expect((await vente(F1)).poseePar).toBe("Compte supprimé");
  });

  it("la dernière vente quitte la liste : la zone du message reste en place", async () => {
    h.commissions = [];
    const { container } = await rendre();
    expect(screen.getByText("Aucune vente à vérifier.")).toBeTruthy();
    expect(container.querySelector('[tabindex="-1"]')).not.toBeNull();
  });
});
