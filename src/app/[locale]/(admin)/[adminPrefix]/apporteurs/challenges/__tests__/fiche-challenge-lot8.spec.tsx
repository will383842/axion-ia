/**
 * Lot 8 — fiche d'un challenge : Publier (action pleine), Archiver (zone sensible, danger),
 * lien « Primes à valider (n) » ; page des primes : Valider / Refuser appellent leur action.
 */
import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  statut: "publie" as string,
  publier: vi.fn(),
  archiver: vi.fn(),
  valider: vi.fn(),
  refuser: vi.fn(),
  primesActives: true,
  nbAValider: 3,
  prime: {} as Record<string, unknown>,
  versees: [] as string[],
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "admin" }),
}));
vi.mock("@/features/dossier-client/acces", () => ({
  gardeLectureEchanges: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("@/server/auth/habilitations", () => ({ peutEngager: () => true }));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-primes", () => ({
  challengesPrimesActifs: () => h.primesActives,
}));
vi.mock("@/features/apporteurs-reseau/actions-challenges-console", () => ({
  publierChallengeAction: (fd: FormData) => h.publier(fd),
  archiverChallengeAction: (fd: FormData) => h.archiver(fd),
  enregistrerBrouillonAction: async () => ({}),
}));
vi.mock("@/features/apporteurs-reseau/actions-cartes-affiche-console", () => ({
  ajouterCartesAfficheAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/actions-annonce-console", () => ({
  deciderAnnonceAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/etape-annonce-challenge", () => ({
  compterDestinataires: async () => 0,
}));
// Version couverte simulée : aucune version réelle ne prévoit encore les primes.
vi.mock("@/features/apporteurs-reseau/contrat-primes", () => ({
  contratCouvreLesPrimes: () => true,
}));
vi.mock("@/features/apporteurs-reseau/actions-primes-lot", () => ({
  validerPrimesEnLotAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/actions-primes-console", () => ({
  validerPrimeAction: (fd: FormData) => h.valider(fd),
  refuserPrimeAction: (fd: FormData) => h.refuser(fd),
  confirmerReprisePrimeAction: async () => undefined,
  garderPrimeAction: async () => undefined,
  reprendrePrimePourFraudeAction: async () => undefined,
  relancerConstatAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireChallenge: async (id: string) => ({
    id,
    titre: "Challenge fictif",
    statut: h.statut,
    produit: "journee-ia",
    critere: "facturees_dans_la_periode",
    seuil: 2,
    primeHtCents: 30000,
    debutLe: "2099-01-01",
    finLe: "2099-02-01",
    paiementJusquAu: null,
    reglement: "Règlement fictif",
    reglementSha256: null,
    version: 1,
  }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengePalier: { findMany: async () => [] },
    challengeMandatFacture: { findMany: async () => [] },
    challengePrime: {
      count: async () => h.nbAValider,
      findMany: async () => [
        {
          id: "p1",
          apporteurId: "a1",
          nbJournees: 2,
          atteintLe: new Date("2026-10-02"),
          statut: "a_valider",
          ...h.prime,
        },
      ],
    },
    commissionApporteur: {
      findMany: async () => h.versees.map((id) => ({ id })),
      findUnique: async (a: { where: { id: string } }) => ({
        id: a.where.id,
        montantCents: 11_100,
        statut: h.versees.includes(a.where.id) ? "versee" : "due",
      }),
    },
    challengePrimeVersement: {
      findMany: async () => [
        { id: "v1", palierRang: 1, montantHtCents: 11_100, commissionId: "c1" },
        { id: "v2", palierRang: 2, montantHtCents: 22_200, commissionId: "c2" },
      ],
    },
    apporteurAvenant: { findMany: async () => [] },
    apporteurReseau: { findMany: async () => [{ id: "a1", prenom: "x", nom: "y" }] },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));

import Fiche from "../[id]/page";
import Primes from "../[id]/primes/page";

const ID = "11111111-1111-4111-8111-111111111111";
const params = Promise.resolve({ adminPrefix: "admin", id: ID });
const sp = Promise.resolve({});

beforeEach(() => {
  vi.clearAllMocks();
  h.statut = "publie";
  h.primesActives = true;
  h.nbAValider = 3;
  h.prime = {};
  h.versees = [];
});

describe("Fiche d'un challenge (lot 8)", () => {
  it("publié : lien vers les primes avec le compte, Archiver en danger dans la zone sensible", async () => {
    render(await Fiche({ params, searchParams: sp }));
    const lien = screen.getByRole("link", { name: "Primes à valider (3)" });
    expect(lien.getAttribute("href")).toBe(`/fr/admin/apporteurs/challenges/${ID}/primes`);
    expect(screen.getByText("Zone sensible")).toBeTruthy();
    const archiver = screen.getByRole("button", { name: "Archiver le challenge" });
    expect(archiver.className).toContain("admin-button-danger");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(archiver);
    await waitFor(() => expect(h.archiver).toHaveBeenCalledTimes(1));
    const fd = h.archiver.mock.calls[0]![0] as FormData;
    expect(fd.get("id")).toBe(ID);
    expect(fd.get("confirmer")).toBe("oui");
  });

  it("pas de lien vers les primes quand leur interrupteur est éteint ou en brouillon", async () => {
    h.primesActives = false;
    const a = render(await Fiche({ params, searchParams: sp }));
    expect(screen.queryByRole("link", { name: /Primes/ })).toBeNull();
    a.unmount();
    h.primesActives = true;
    h.statut = "brouillon";
    render(await Fiche({ params, searchParams: sp }));
    expect(screen.queryByRole("link", { name: /Primes/ })).toBeNull();
  });

  it("brouillon : Publier est l'action pleine et appelle publierChallengeAction", async () => {
    h.statut = "brouillon";
    render(await Fiche({ params, searchParams: sp }));
    const publier = screen.getByRole("button", { name: "Publier le challenge" });
    expect(publier.className).toBe("admin-button");
    for (const c of screen.getAllByRole("checkbox")) await userEvent.click(c);
    await userEvent.click(publier);
    await waitFor(() => expect(h.publier).toHaveBeenCalledTimes(1));
    expect((h.publier.mock.calls[0]![0] as FormData).get("id")).toBe(ID);
  });

  it("aperçu de l'affiche : brouillon ET publié, la version enregistrée, aucun lien vers l'espace", async () => {
    for (const statut of ["brouillon", "publie"]) {
      h.statut = statut;
      const r = render(await Fiche({ params, searchParams: sp }));
      const apercu = screen.getByRole("region", { name: "Aperçu de l'affiche" });
      expect(apercu.textContent).toContain("Challenge fictif");
      const hrefs = Array.from(apercu.querySelectorAll("a")).map((a) => a.getAttribute("href"));
      const base = `/fr/admin/apporteurs/challenges/${ID}/affiche`;
      expect(hrefs).toEqual([`${base}/pdf`, `${base}/pdf?dl=1`, base]);
      expect(screen.getByText("Ouvrir le PDF")).toBeTruthy();
      // L'encart texte reste en dessous (l'accueil de l'espace l'affiche toujours).
      expect(screen.getByRole("group", { name: "Aperçu de l'encart de l'espace" })).toBeTruthy();
      r.unmount();
    }
  });

  it("lien de retour uniforme au-dessus de l'en-tête", async () => {
    render(await Fiche({ params, searchParams: sp }));
    expect(screen.getByRole("link", { name: "← Challenges" }).getAttribute("href")).toBe(
      "/fr/admin/apporteurs/challenges",
    );
  });
});

describe("Primes d'un challenge (lot 8)", () => {
  it("Valider et Refuser appellent leur action avec la prime et le challenge", async () => {
    render(await Primes({ params, searchParams: sp }));
    await userEvent.click(screen.getByRole("button", { name: "Valider" }));
    expect(h.valider).not.toHaveBeenCalled(); // la case est obligatoire
    await userEvent.click(screen.getByRole("checkbox", { name: /Origine de chaque Journée/ }));
    await userEvent.click(screen.getByRole("button", { name: "Valider" }));
    await waitFor(() => expect(h.valider).toHaveBeenCalledTimes(1));
    expect((h.valider.mock.calls[0]![0] as FormData).get("origine")).toBe("on");
    expect(screen.queryByLabelText(/ce que vous avez vérifié/)).toBeNull();
    const v = h.valider.mock.calls[0]![0] as FormData;
    expect(v.get("id")).toBe("p1");
    expect(v.get("challengeId")).toBe(ID);
    await userEvent.type(screen.getByLabelText("Motif du refus"), "Hors règle");
    await userEvent.click(screen.getByRole("button", { name: "Refuser" }));
    await waitFor(() => expect(h.refuser).toHaveBeenCalledTimes(1));
    expect((h.refuser.mock.calls[0]![0] as FormData).get("motif")).toBe("Hors règle");
  });

  it("adresse ou domaine en commun : un champ demande ce qui a été vérifié", async () => {
    h.prime = { motif: "[contrôle] lien_client : à vérifier" };
    render(await Primes({ params, searchParams: sp }));
    await userEvent.click(screen.getByRole("checkbox", { name: /Origine de chaque Journée/ }));
    await userEvent.type(screen.getByLabelText(/ce que vous avez vérifié/), "SIREN différents");
    await userEvent.click(screen.getByRole("button", { name: "Valider" }));
    await waitFor(() => expect(h.valider).toHaveBeenCalledTimes(1));
    expect((h.valider.mock.calls[0]![0] as FormData).get("lien")).toBe("SIREN différents");
  });

  it("à reprendre : « Confirmer » avant le virement, « fraude » après", async () => {
    h.prime = { statut: "a_reprendre", commissionId: "c1" };
    const avant = render(await Primes({ params, searchParams: sp }));
    expect(screen.getByRole("button", { name: "Confirmer la reprise" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Reprendre pour fraude" })).toBeNull();
    avant.unmount();
    h.versees = ["c1"];
    render(await Primes({ params, searchParams: sp }));
    expect(screen.queryByRole("button", { name: "Confirmer la reprise" })).toBeNull();
    expect(screen.getByRole("button", { name: "Garder la prime" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reprendre pour fraude" })).toBeTruthy();
  });

  it("à reprendre en deux sommes : « Confirmer » reste tant que l'une n'est pas virée", async () => {
    h.prime = { statut: "a_reprendre", commissionId: "c1", palierRang: 2 };
    h.versees = ["c1"];
    const avant = render(await Primes({ params, searchParams: sp }));
    expect(screen.getByRole("button", { name: "Confirmer la reprise" })).toBeTruthy();
    avant.unmount();
    h.versees = ["c1", "c2"];
    render(await Primes({ params, searchParams: sp }));
    expect(screen.queryByRole("button", { name: "Confirmer la reprise" })).toBeNull();
  });
});
