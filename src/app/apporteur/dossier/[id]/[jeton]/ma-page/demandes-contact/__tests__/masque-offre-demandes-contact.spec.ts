/**
 * @vitest-environment node
 */
// Le masque de l'offre s'applique à la page « demandes de contact » ET à son export JSON :
// avant la prise, rien de nominatif ; après la prise (ou hors régime), les données sont visibles.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  allume: vi.fn(),
  dossier: vi.fn(),
  demandes: { findMany: vi.fn() },
  subs: { findMany: vi.fn() },
}));

vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMemberDemande: m.demandes, submission: m.subs },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { accesDemandesContact: "k", fenetreRappel: "f" },
  interrupteurEquipeActif: m.allume,
}));
vi.mock("@/server/equipe/demandes/reprise", () => ({ JOB_ID_DEMANDE_VIA_PAGE: "d:" }));
vi.mock("@/server/rgpd/ecarter-au-lieu-d-effacer", () => ({
  ecarterPourDemandeEffacement: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));

import { GET } from "../export/route";
import { libelleDemandeMasquee } from "../textes";
import { lireAccesDemandesContact } from "@/server/equipe/demandes/acces-collaborateur";

const ID = "33333333-3333-4333-8333-333333333333";
const SIRET = "12345678900011"; // jamais lu ni exporté, avant comme après la prise
const NOMINATIF = [
  "Boulangerie Martin",
  "Paul Martin",
  "0600000000",
  "paul@example.org",
  "Mon message prive",
];

const ligne = (p: Record<string, unknown>) => ({
  submissionId: "s1",
  creeAt: new Date("2026-12-01T10:00:00Z"),
  informe: "avec_coordonnees",
  regime: "garde_v3",
  rappelSouhaite: true,
  rappelPersonneAt: null,
  rappelPersonneIssue: null,
  secondEssaiAt: null,
  secondEssaiIssue: null,
  ...p,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.allume.mockResolvedValue(true);
  m.dossier.mockResolvedValue({ id: ID, statut: "signe", restreint: false });
  m.subs.findMany.mockResolvedValue([
    {
      id: "s1",
      companyName: "Boulangerie Martin",
      siret: "12345678900011",
      contactName: "Paul Martin",
      contactPhone: "0600000000",
      contactEmail: "paul@example.org",
      details: { ville: "Lyon", message: "Mon message prive" },
    },
  ]);
});

describe("masque de l'offre : page (lireAccesDemandesContact)", () => {
  it("avant la prise : aucune donnée nominative", async () => {
    m.demandes.findMany.mockResolvedValue([ligne({})]);
    const r = await lireAccesDemandesContact(ID);
    expect(r.demandes[0]).toMatchObject({
      contact: null,
      telephone: null,
      email: null,
      message: null,
      entreprise: null,
      masquee: true,
      ville: null, // texte libre du client : ni affichée ni exportée avant la prise
    });
    const json = JSON.stringify(r);
    for (const v of [...NOMINATIF, SIRET, "Lyon"]) expect(json).not.toContain(v);
  });
  it("après la prise : les données sont visibles", async () => {
    m.demandes.findMany.mockResolvedValue([ligne({ rappelPersonneIssue: "acceptee" })]);
    const r = await lireAccesDemandesContact(ID);
    expect(r.demandes[0]).toMatchObject({
      contact: "Paul Martin",
      telephone: "0600000000",
      email: "paul@example.org",
      message: "Mon message prive",
      entreprise: "Boulangerie Martin",
      masquee: false,
      ville: "Lyon",
    });
  });
  it("hors régime : parcours habituel, données visibles", async () => {
    m.demandes.findMany.mockResolvedValue([ligne({ regime: null })]);
    const r = await lireAccesDemandesContact(ID);
    expect(r.demandes[0]!.email).toBe("paul@example.org");
  });
});

describe("masque de l'offre : export JSON (route)", () => {
  const appel = () =>
    GET(new Request("http://x"), { params: Promise.resolve({ id: ID, jeton: "j" }) });
  it("avant la prise : le corps téléchargé ne contient rien de nominatif", async () => {
    m.demandes.findMany.mockResolvedValue([ligne({})]);
    const res = await appel();
    expect(res.status).toBe(200);
    const corps = await res.text();
    for (const v of [...NOMINATIF, SIRET, "Lyon"]) expect(corps).not.toContain(v);
  });
  it("après la prise : le corps contient les données", async () => {
    m.demandes.findMany.mockResolvedValue([ligne({ rappelPersonneIssue: "acceptee" })]);
    const corps = await (await appel()).text();
    for (const v of NOMINATIF) expect(corps).toContain(v);
    expect(corps).not.toContain(SIRET);
  });
});

describe("masque de l'offre : libellé et export", () => {
  it("libellé : « Demande reçue le JJ/MM à H h MM », heure de Paris, aucun numéro", () => {
    expect(libelleDemandeMasquee(new Date("2026-12-01T10:00:00Z"))).toBe(
      "Demande reçue le 01/12 à 11 h 00",
    );
    // Heure d'été : UTC+2.
    expect(libelleDemandeMasquee(new Date("2026-07-01T07:05:00Z"))).toBe(
      "Demande reçue le 01/07 à 9 h 05",
    );
  });
  it("export avant la prise : entreprise null ; après la prise : nom de l'entreprise", async () => {
    const appel = () =>
      GET(new Request("http://x"), { params: Promise.resolve({ id: ID, jeton: "j" }) });
    m.demandes.findMany.mockResolvedValue([ligne({})]);
    expect((await (await appel()).json()).demandes[0].entreprise).toBeNull();
    m.demandes.findMany.mockResolvedValue([ligne({ rappelPersonneIssue: "acceptee" })]);
    expect((await (await appel()).json()).demandes[0].entreprise).toBe("Boulangerie Martin");
  });
});
