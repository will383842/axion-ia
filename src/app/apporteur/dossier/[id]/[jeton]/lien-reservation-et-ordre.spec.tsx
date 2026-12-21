// « Mes entreprises » : lien personnel de réservation (interrupteur), ordre liste/formulaire, encadré replié.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  dossier: {} as Record<string, unknown>,
  declarations: [] as Array<Record<string, unknown>>,
  assurer: vi.fn(async (id: string) => `code-${id}`),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => {} }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("./actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("./actions-declaration", () => ({
  declarerEntrepriseAction: vi.fn(),
  rechercherEntrepriseDeclarationAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async () => h.declarations),
}));
vi.mock("@/features/apporteurs-reseau/code-reservation-base", () => ({
  assurerCodeReservation: h.assurer,
}));

import Page from "./entreprises/page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const decl = (id: string, etat: string) => ({
  id,
  denomination: `Société ${id}`,
  recueAt: new Date("2026-12-01T10:00:00Z"),
  etat,
  jusquAu: new Date("2027-02-01T10:00:00Z"),
  joursRestants: 40,
  prestation: null,
  horsGrille: false,
});
const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ id: ID, jeton: "j" }) }));

beforeEach(() => {
  vi.unstubAllEnvs();
  h.assurer.mockClear();
  h.dossier = {
    id: ID,
    statut: "signe",
    prenom: "Marie",
    restreint: false,
    regleAttribution: null,
    contratDepuis2_8: true,
  };
  h.declarations = [decl("a", "reservee"), decl("b", "terminee")];
});

describe("lien personnel de réservation", () => {
  it("interrupteur éteint : aucun code écrit, aucun bloc", async () => {
    const html = await rendre();
    expect(h.assurer).not.toHaveBeenCalled();
    expect(html).not.toContain("réserver une visio");
    expect(html).not.toContain("/rdv/");
  });

  it("interrupteur allumé : un <details> replié, pour les seules déclarations réservées", async () => {
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "true");
    const html = await rendre();
    expect(h.assurer).toHaveBeenCalledTimes(1);
    expect(h.assurer).toHaveBeenCalledWith("a");
    expect(html).toContain("/rdv/code-a");
    expect(html).not.toContain("/rdv/code-b");
    expect(html).toMatch(/<details(?![^>]*\sopen)[^>]*>\s*<summary[^>]*>[^<]*lien/i);
  });
});

describe("ordre sur mobile", () => {
  it("avec déclaration : la liste d'abord, puis le formulaire ; l'encadré est replié", async () => {
    const html = await rendre();
    expect(html.indexOf('id="liste-declarations"')).toBeLessThan(html.indexOf('id="declarer"'));
    expect(html).toMatch(/<details(?![^>]*\sopen)[^>]*>\s*<summary[^>]*>Comment ça se passe/);
  });

  it("sans déclaration : le formulaire d'abord", async () => {
    h.declarations = [];
    const html = await rendre();
    expect(html.indexOf('id="declarer"')).toBeLessThan(html.indexOf('id="liste-declarations"'));
  });
});
