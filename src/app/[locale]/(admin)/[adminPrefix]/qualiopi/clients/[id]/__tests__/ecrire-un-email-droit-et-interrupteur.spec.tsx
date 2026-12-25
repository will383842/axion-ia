/**
 * E-mail écrit à la main, lot 5 : le bouton « Écrire un e-mail » et l'historique sur la fiche.
 * VRAIE page et VRAIE `gardePage`. Sans le droit ou interrupteur éteint : rien de rendu et aucune
 * lecture de plus.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Sans base : le double du build (`stub.invalid`) répond vide à toute lecture.
vi.hoisted(() => {
  process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
});

const d = vi.hoisted(() => ({
  session: null as unknown,
  historique: vi.fn(async (_props: unknown) => "HISTORIQUE-DES-EMAILS"),
}));

vi.mock("@/components/admin/dossier-client/fiche/emplacements", async () => ({
  ...(await import("./_emplacements-vides")).emplacementsVides,
}));
vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/server/qualiopi/crm/clients", async (orig) => {
  const { FICHE_360 } = await import("./_fiche-client-rendu");
  return {
    ...(await orig<typeof import("@/server/qualiopi/crm/clients")>()),
    getClient360: () => Promise.resolve(FICHE_360),
  };
});
vi.mock("@/features/dossier-client/queries", () => ({
  lireFaitsDuClient: vi.fn(async () => []),
  lireProjetsDuClient: vi.fn(async () => []),
  lireFaitsARanger: vi.fn(async () => []),
  lireRencontresDuClient: vi.fn(async () => []),
  lirePersonnesDuClient: vi.fn(async () => [
    {
      id: "7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
      nom: "Camille Test",
      fonction: null,
      rencontree: true,
      telephone: null,
      statut: "actif",
      estContactFacturation: false,
      oppositionIaLe: null,
      adresses: [{ email: "camille@atelier-fictif.example", nature: "pro" }],
      roles: [],
    },
  ]),
}));
vi.mock("@/features/dossier-client/actions", () => ({
  ajouterPersonneFormAction: vi.fn(),
  basculerOppositionIaFormAction: vi.fn(),
  creerProjetFormAction: vi.fn(),
  garderCetteValeurFormAction: vi.fn(),
  confirmerSirenFormAction: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/clients", () => ({
  updateClientAction: vi.fn(),
  rafraichirEffectifInseeFormAction: vi.fn(),
}));
vi.mock("@/components/admin/email-manuel/HistoriqueEmailsManuels", () => ({
  HistoriqueEmailsManuels: (p: unknown) => d.historique(p),
}));

import Page from "@/app/[locale]/(admin)/[adminPrefix]/qualiopi/clients/[id]/page";
import { ID_CLIENT, rendreFiche } from "./_fiche-client-rendu";

const BOUTON = "Écrire un e-mail";
const CONTACT = 'aria-label="Écrire un e-mail à Camille Test"';

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllEnvs());

describe("fiche client : écrire un e-mail", () => {
  it.each(["super_admin", "admin"])(
    "rôle « %s », allumé : bouton, contact, historique",
    async (role) => {
      vi.stubEnv("EMAIL_MANUEL_ACTIF", "true");
      d.session = { user: { id: "u1", role } };
      const personnes = await rendreFiche(Page, "personnes");
      expect(personnes).toContain(BOUTON);
      expect(personnes).toContain(CONTACT);
      const emails = await rendreFiche(Page, "emails");
      // Le bouton de l'EN-TÊTE : sur cet onglet, aucun contact n'en porte un.
      expect(emails).toContain(BOUTON);
      expect(emails).not.toContain(CONTACT);
      expect(emails).toContain("HISTORIQUE-DES-EMAILS");
      expect(d.historique).toHaveBeenCalledWith({ clientId: ID_CLIENT, acteurId: "u1" });
    },
  );

  it.each([
    ["super_admin", ""],
    ["admin", "false"],
    ["secretaire", "true"],
    ["responsable_qualite", "true"],
  ])("rôle « %s », interrupteur « %s » : rien, et aucune lecture", async (role, interrupteur) => {
    vi.stubEnv("EMAIL_MANUEL_ACTIF", interrupteur);
    d.session = { user: { id: "u1", role } };
    for (const onglet of ["personnes", "emails"]) {
      expect(await rendreFiche(Page, onglet)).not.toContain(BOUTON);
    }
    expect(d.historique).not.toHaveBeenCalled();
  });
});

// Lot 1 fiche client : le bloc « Questionnaire avant audit » lit la base ; ces specs ne la touchent pas.
vi.mock("@/features/dossier-client/questionnaires-de-la-fiche", () => ({
  lireQuestionnairesDeLaFiche: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/features/dossier-client/fil-des-echanges", async (orig) => ({
  ...(await orig<typeof import("@/features/dossier-client/fil-des-echanges")>()),
  lireFilDesEchanges: vi.fn().mockResolvedValue({ fil: [], sourcesEnPanne: 0 }),
}));
