/**
 * A5 / A6 — la fiche d'un challenge : bloc « Annonce par e-mail » à la publication, ligne d'état d'un
 * publié, bouton « Annoncer ce challenge » (rôle le plus élevé seul). Données FICTIVES.
 */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  statut: "brouillon" as string,
  decision: null as string | null,
  role: "super_admin" as string,
  finLe: "2099-01-31",
  programmee: null as string | null,
  compter: vi.fn(async (..._a: unknown[]) => 7),
}));

vi.mock("@/features/apporteurs-reseau/actions-primes-console", () => ({
  appliquerAmeliorationAction: vi.fn(),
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
  MOTIF_REFUS: { publier_challenge: "Publication réservée." },
  peutEngager: (role: string, acte: string) =>
    ["decider_annonce", "ajouter_cartes_affiche", "publier_challenge"].includes(acte)
      ? role === "super_admin"
      : true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-primes", () => ({
  challengesPrimesActifs: () => false,
}));
vi.mock("@/features/apporteurs-reseau/actions-challenges-console", () => ({
  publierChallengeAction: async () => undefined,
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
    finLe: h.finLe,
    paiementJusquAu: "2099-03-31",
    reglement: "Règlement fictif",
    reglementSha256: null,
    version: "v",
    annonceDecision: h.decision,
    annonceDecideeAt: new Date("2098-12-10T09:00:00.000Z"),
    ...(h.programmee ? { publicationProgrammeeLe: new Date(h.programmee) } : {}),
    annonceTermineeAt: h.decision === "envoyee" ? new Date("2098-12-20T07:30:00.000Z") : null,
  }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeAnnonce: { count: async () => 12 },
    challengePalier: { findMany: async () => [] },
    challengePrime: { count: async () => 0 },
  },
}));

import Fiche from "../[id]/page";

const ID = "11111111-1111-4111-8111-111111111111";
const params = Promise.resolve({ adminPrefix: "admin", id: ID });
const sp = Promise.resolve({});

beforeEach(() => {
  vi.clearAllMocks();
  h.statut = "brouillon";
  h.decision = null;
  h.role = "super_admin";
  h.finLe = "2099-01-31";
  h.programmee = null;
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED = "true";
});

describe("A5 : bloc « Annonce par e-mail » à la publication", () => {
  it("interrupteurs allumés : date d'envoi, nombre (sans liste), lien vers l'e-mail, case requise", async () => {
    render(await Fiche({ params, searchParams: sp }));
    expect(screen.getByText("Annonce par e-mail")).toBeTruthy();
    expect(
      screen.getByText(/Envoi prévu le 20\/12\/2098, à 7 apporteurs sous contrat/),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Voir l'e-mail" }).getAttribute("href")).toBe(
      "/fr/admin/emails/gabarits/apporteur-challenge-annonce",
    );
    const case6 = document.querySelector('input[name="case6"]') as HTMLInputElement;
    expect(case6.required).toBe(true);
    expect(
      screen.getByText(/partira aux apporteurs sous contrat le 20\/12\/2098, une seule fois/),
    ).toBeTruthy();
  });
  it.each(["APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "APPORTEUR_CHALLENGES_ESPACE_ENABLED"])(
    "%s éteint : pas de bloc, pas de case, phrase explicite",
    async (cle) => {
      delete process.env[cle];
      render(await Fiche({ params, searchParams: sp }));
      expect(screen.queryByText("Annonce par e-mail")).toBeNull();
      expect(document.querySelector('input[name="case6"]')).toBeNull();
      expect(screen.getByText("Aucun e-mail d'annonce ne partira pour ce challenge.")).toBeTruthy();
      expect(h.compter).not.toHaveBeenCalled();
    },
  );
});

describe("A5 : qui ne publie pas ne fait pas lire les destinataires", () => {
  it.each(["admin", "editor", "viewer"])(
    "brouillon vu par le rôle %s : la liste n'est pas lue",
    async (role) => {
      h.role = role;
      render(await Fiche({ params, searchParams: sp }));
      expect(h.compter).not.toHaveBeenCalled();
      expect(screen.queryByText("Annonce par e-mail")).toBeNull();
    },
  );
});

describe("A5 : ligne d'état d'un challenge publié", () => {
  it.each([
    [null, "Aucune annonce."],
    ["a_envoyer", "Annonce prévue le 20/12/2098."],
    ["envoyee", "Annonce envoyée le 20/12/2098 à 12 apporteurs."],
    ["expiree", "Annonce expirée : rien n'est parti."],
  ])("décision %s", async (decision, texte) => {
    h.statut = "publie";
    h.decision = decision;
    render(await Fiche({ params, searchParams: sp }));
    expect(screen.getByTestId("etat-annonce").textContent).toBe(texte);
  });
});

describe("R2 : un brouillon programmé dit sa date sur la fiche", () => {
  it("date à venir", async () => {
    h.programmee = "2098-12-15T08:00:00.000Z";
    render(await Fiche({ params, searchParams: sp }));
    expect(screen.getByText("Publication programmée le 15/12/2098.")).toBeTruthy();
  });
  it("date passée : elle n'a pas eu lieu", async () => {
    h.programmee = "2020-01-15T08:00:00.000Z";
    render(await Fiche({ params, searchParams: sp }));
    expect(
      screen.getByText("Publication prévue le 15/01/2020 : elle n'a pas eu lieu."),
    ).toBeTruthy();
  });
  it("pas de programmation : aucune phrase", async () => {
    render(await Fiche({ params, searchParams: sp }));
    expect(screen.queryByTestId("publication-programmee")).toBeNull();
  });
});

describe("A6 : annoncer un challenge publié avant la fonction", () => {
  beforeEach(() => {
    h.statut = "publie";
  });
  it("super_admin, publié, décision vide : bouton et case de confirmation", async () => {
    render(await Fiche({ params, searchParams: sp }));
    expect(screen.getByRole("button", { name: "Annoncer ce challenge" })).toBeTruthy();
    expect(
      screen.getByText(
        /Je décide d'envoyer maintenant l'annonce de ce challenge à 7 apporteurs. Elle ne partira qu'une fois./,
      ),
    ).toBeTruthy();
  });
  it.each([
    ["rôle inférieur", () => (h.role = "admin")],
    ["décision déjà posée", () => (h.decision = "envoyee")],
    ["challenge terminé", () => (h.finLe = "2000-01-31")],
    ["interrupteur éteint", () => delete process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED],
    ["brouillon", () => (h.statut = "brouillon")],
  ])("%s : aucun bouton", async (_n, regler) => {
    regler();
    render(await Fiche({ params, searchParams: sp }));
    expect(screen.queryByRole("button", { name: "Annoncer ce challenge" })).toBeNull();
  });
});
