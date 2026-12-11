/**
 * Aperçus avant validation : la fiche montre carte, règlement et e-mail AVANT les boutons ; rien
 * n'est envoyé ni publié par l'aperçu ; publier reste réservé au super_admin. Données FICTIVES.
 */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin" as string,
  rendu: vi.fn(async (..._a: unknown[]) => ({
    subject: "Annonce d'une prime exceptionnelle",
    html: "<p>Bonjour Camille</p>",
    text: "",
    famille: null,
  })),
  publier: vi.fn(async () => undefined),
  compter: vi.fn(async (..._a: unknown[]) => 7),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/server/auth/habilitations", () => ({
  MOTIF_REFUS: { publier_challenge: "Réservé au super administrateur." },
  peutEngager: (role: string, acte: string) =>
    acte === "publier_challenge" ? role === "super_admin" : true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-primes", () => ({
  challengesPrimesActifs: () => false,
}));
vi.mock("@/features/apporteurs-reseau/actions-challenges-console", () => ({
  publierChallengeAction: (...a: unknown[]) => (h.publier as (...x: unknown[]) => unknown)(...a),
  archiverChallengeAction: async () => undefined,
  enregistrerBrouillonAction: async () => ({}),
}));
vi.mock("@/features/apporteurs-reseau/actions-cartes-affiche-console", () => ({
  ajouterCartesAfficheAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/actions-annonce-console", () => ({
  deciderAnnonceAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/etape-annonce-challenge", () => ({
  compterDestinataires: (...a: unknown[]) => h.compter(...a),
}));
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: (...a: unknown[]) => h.rendu(...a),
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireChallenge: async (id: string) => ({
    id,
    titre: "Challenge fictif",
    statut: "brouillon",
    produit: "journee-ia",
    critere: "facturees_dans_la_periode",
    seuil: 2,
    primeHtCents: 30000,
    debutLe: "2099-01-01",
    finLe: "2099-01-31",
    paiementJusquAu: "2099-03-31",
    reglement: "Règlement fictif complet",
    reglementSha256: null,
    version: "v",
    annonceDecision: null,
    annonceDecideeAt: null,
    annonceTermineeAt: null,
  }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { challengeAnnonce: { count: async () => 0 }, challengePrime: { count: async () => 0 } },
}));

import Fiche from "../[id]/page";

const ID = "11111111-1111-4111-8111-111111111111";
const params = Promise.resolve({ adminPrefix: "admin", id: ID });
const sp = Promise.resolve({});

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "super_admin";
});

describe("aperçus avant validation", () => {
  it("les aperçus et les onglets Ordinateur / Mobile s'affichent avant le bouton Publier", async () => {
    render(await Fiche({ params, searchParams: sp }));
    const apercus = screen.getByRole("region", { name: "Aperçus pour l'apporteur" });
    expect(apercus).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ordinateur" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mobile" })).toBeTruthy();
    for (const nom of ["Carte de l'accueil", "Règlement", "E-mail d'annonce"]) {
      expect(screen.getByRole("button", { name: nom })).toBeTruthy();
    }
    const publier = screen.getByRole("button", { name: "Publier le challenge" });
    expect(
      apercus.compareDocumentPosition(publier) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("le récapitulatif en une ligne dit ce qui va se passer", async () => {
    render(await Fiche({ params, searchParams: sp }));
    expect(screen.getByTestId("recapitulatif").textContent).toMatch(
      /Publier : visible de 7 apporteurs/,
    );
  });

  it("rendre l'aperçu n'envoie rien et ne publie rien : seul le rendu du gabarit est appelé", async () => {
    render(await Fiche({ params, searchParams: sp }));
    expect(h.rendu).toHaveBeenCalledTimes(1);
    expect(h.rendu.mock.calls[0]?.[0]).toBe("apporteur-challenge-annonce");
    expect(h.publier).not.toHaveBeenCalled();
  });

  it("rôle autre que super_admin : aperçus visibles, aucun bouton Publier", async () => {
    h.role = "admin";
    render(await Fiche({ params, searchParams: sp }));
    expect(screen.getByRole("region", { name: "Aperçus pour l'apporteur" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Publier le challenge" })).toBeNull();
  });
});
