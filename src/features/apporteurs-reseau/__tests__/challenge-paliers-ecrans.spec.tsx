// Écrans des challenges à niveaux : rôle refusé sur « Nouveau challenge », et fiche d'un brouillon à
// niveaux (jamais le formulaire à un seuil, qui n'en montrerait qu'un). Montants inventés.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const h = vi.hoisted(() => ({
  role: "admin",
  statut: "brouillon",
  lecture: vi.fn(),
  ecriture: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/actions-primes-console", () => ({
  appliquerAmeliorationAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  useParams: () => ({}),
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: { findUnique: h.lecture, update: h.ecriture, create: h.ecriture },
    challengePalier: {
      findMany: async () => [
        { challengeId: ID, versionReglement: 1, rang: 1, seuilJournees: 3, montantHtCents: 11100 },
        { challengeId: ID, versionReglement: 1, rang: 2, seuilJournees: 7, montantHtCents: 44400 },
      ],
    },
  },
}));
// Aucun état à montrer : la fiche reste celle que ce test regarde.
vi.mock("../challenge-suspension", () => ({ lireEtatConsoleChallenge: async () => null }));
vi.mock("../actions-cartes-affiche-console", () => ({ ajouterCartesAfficheAction: vi.fn() }));
vi.mock("../actions-annonce-console", () => ({ deciderAnnonceAction: vi.fn() }));
vi.mock("../etape-annonce-challenge", () => ({ compterDestinataires: async () => 0 }));
vi.mock("../actions-challenges-console", () => ({
  archiverChallengeAction: vi.fn(),
  publierChallengeAction: vi.fn(),
  enregistrerBrouillonAction: vi.fn(),
  creerChallengePaliersAction: vi.fn(),
  ecarterBrouillonAction: vi.fn(),
}));
vi.mock("../challenge-donnees", () => ({
  lireChallenge: async () => ({
    id: ID,
    titre: "Challenge de test",
    debutLe: "2031-05-01",
    finLe: "2031-05-31",
    paiementJusquAu: "2031-07-15",
    produit: "journee-ia",
    critere: "facturees_dans_la_periode",
    seuil: 3,
    primeHtCents: 11100,
    reglement: "R",
    reglementSha256: null,
    statut: h.statut,
    publieAt: null,
    archiveLe: h.statut === "archive" ? "2031-05-10" : null,
    creeAt: new Date(),
    version: "v",
  }),
}));

import FichePage from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/[id]/page";
import NouveauPage from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/nouveau/page";

const fiche = async () =>
  renderToStaticMarkup(
    await FichePage({
      params: Promise.resolve({ adminPrefix: "x", id: ID }),
      searchParams: Promise.resolve({}),
    }),
  );

beforeEach(() => {
  h.lecture.mockReset().mockResolvedValue({ version: 1, niveau: "mensuel" });
  h.ecriture.mockReset();
  h.role = "admin";
  h.statut = "brouillon";
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
});

describe("écrans des challenges à niveaux", () => {
  it("« Nouveau challenge » refuse un rôle qui ne crée pas de challenge", async () => {
    h.role = "secretaire";
    const html = renderToStaticMarkup(
      await NouveauPage({ params: Promise.resolve({ adminPrefix: "x" }) }),
    );
    expect(html).toContain("Seul un administrateur peut créer un challenge.");
    expect(html).not.toContain("<form");
  });

  it("fiche d'un brouillon à niveaux : tous les niveaux, « Reprendre », pas l'ancien formulaire", async () => {
    const html = await fiche();
    expect(html).toContain("À partir de 7 Journées");
    expect(html).toContain(`nouveau?depuis=${ID}`);
    expect(html).not.toContain('name="seuil"');
  });

  it("brouillon mis à l'écart : jamais publié, aucune prime, pas de lien « Primes »", async () => {
    h.statut = "archive";
    const html = await fiche();
    expect(html).toContain("il n&#x27;a jamais été publié, aucune prime n&#x27;est due");
    expect(html).not.toContain("/primes");
  });

  // Lot 5-D11 : « comme l'apporteur », avant de publier.
  it("publication : les deux aperçus de l'Accueil, sans rien écrire", async () => {
    h.role = "super_admin";
    const html = await fiche();
    expect(html).toContain('aria-label="Avant le début"');
    expect(html).toContain('aria-label="Exemple : avancement inventé"');
    expect(html).toContain("data-vos-challenges");
    expect(h.ecriture).not.toHaveBeenCalled();
  });

  it("publication, réglage des paliers éteint : aucun aperçu de l'Accueil, aucune lecture", async () => {
    h.role = "super_admin";
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    const html = await fiche();
    expect(html).toContain("Publier le challenge");
    expect(html).not.toContain("data-vos-challenges");
    expect(h.lecture).not.toHaveBeenCalled();
  });
});
