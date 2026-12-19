// @vitest-environment node
// Masque de la lecture de l'espace pour TOUS les régimes : vide, garde_v3, appel_v4 et régime inconnu.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  rebonds: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v, encryptPii: (v: string) => v }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "g", fenetreRappel: "f" },
  interrupteurEquipeActif: async () => false,
}));
vi.mock("@/server/equipe/demandes/reprise", () => ({ JOB_ID_DEMANDE_VIA_PAGE: "d:" }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findMany: async () => h.lignes },
    submission: {
      findMany: async () => [
        {
          id: "s1",
          companyName: "Atelier Démo",
          contactName: "Camille Démo",
          contactPhone: "0600000000",
          contactEmail: "camille@exemple.invalid",
          details: { ville: "Villefictive", message: "Mon message" },
        },
      ],
    },
    emailLog: {
      findMany: async (a: { where: { jobId: { in: string[] } } }) =>
        a.where.jobId.in.filter((j) => h.rebonds.includes(j)).map((jobId) => ({ jobId })),
    },
  },
}));

import { coordonneesMasquees, lireDemandesPourEspace } from "../lecture";

const NOW = new Date("2026-12-18T12:00:00Z");
const PRIS = new Date("2026-12-18T10:00:00Z");
const AVANT_LIMITE = new Date("2026-12-18T14:00:00Z");
const ECHUE = new Date("2026-12-18T12:00:00Z");
const ligne = (p: Record<string, unknown>) => ({
  id: "d1",
  submissionId: "s1",
  creeAt: new Date("2026-12-18T09:00:00Z"),
  informe: "avec_coordonnees",
  transmiseAt: new Date("2026-12-18T09:01:00Z"),
  fenetreRappelFinAt: null,
  rappelPersonneAt: null,
  repriseAt: null,
  repriseMotif: null,
  rappelAxionAt: null,
  rappelAxionIssue: null,
  relance1At: null,
  relance2At: null,
  relancesMotif: null,
  calendlyEventId: null,
  issue: "en_cours",
  rappelSouhaite: true,
  regime: null,
  rappelPersonneIssue: null,
  appelPrisAt: null,
  appelJusquAt: null,
  appelEtat: null,
  gardeJusquAt: null,
  appelContactId: null,
  ...p,
});
const champs = async () => {
  const [d] = await lireDemandesPourEspace("a1", NOW);
  return [d!.contactNom, d!.telephone, d!.email, d!.message, d!.ville];
};
const VISIBLE = [
  "Camille Démo",
  "0600000000",
  "camille@exemple.invalid",
  "Mon message",
  "Villefictive",
];
const CACHE = [null, null, null, null, null];

beforeEach(() => {
  h.lignes = [];
  h.rebonds = [];
});

describe("lecture de l'espace : masque par régime", () => {
  it("sans régime : visible, comportement inchangé", async () => {
    h.lignes = [ligne({})];
    expect(await champs()).toEqual(VISIBLE);
  });
  it("garde_v3 : masqué avant l'acceptation, visible après", async () => {
    h.lignes = [ligne({ regime: "garde_v3" })];
    expect(await champs()).toEqual(CACHE);
    h.lignes = [ligne({ regime: "garde_v3", rappelPersonneIssue: "acceptee" })];
    expect(await champs()).toEqual(VISIBLE);
  });
  it("appel_v4 : masqué sans appel pris, visible appel pris, masqué si reprise", async () => {
    h.lignes = [ligne({ regime: "appel_v4" })];
    expect(await champs()).toEqual(CACHE);
    h.lignes = [
      ligne({
        regime: "appel_v4",
        appelEtat: "option",
        appelPrisAt: PRIS,
        appelJusquAt: AVANT_LIMITE,
      }),
    ];
    expect(await champs()).toEqual(VISIBLE);
    h.lignes = [
      ligne({
        regime: "appel_v4",
        appelEtat: "option",
        appelPrisAt: PRIS,
        appelJusquAt: AVANT_LIMITE,
        repriseAt: PRIS,
      }),
    ];
    expect(await champs()).toEqual(CACHE);
  });
  it("appel_v4 : heure limite échue sans contact (ou absente) : masqué ; contact posé : visible", async () => {
    h.lignes = [
      ligne({ regime: "appel_v4", appelEtat: "option", appelPrisAt: PRIS, appelJusquAt: ECHUE }),
    ];
    expect(await champs()).toEqual(CACHE);
    h.lignes = [ligne({ regime: "appel_v4", appelEtat: "option", appelPrisAt: PRIS })];
    expect(await champs()).toEqual(CACHE);
    // Contact déjà noté : la masque l'autorise, mais la carte lit « inconnu » et les champs à plat la suivent : rien.
    h.lignes = [
      ligne({ regime: "appel_v4", appelPrisAt: PRIS, appelJusquAt: ECHUE, appelContactId: "c1" }),
    ];
    expect(await champs()).toEqual(CACHE);
    expect(
      coordonneesMasquees(
        "appel_v4",
        null,
        { appelPrisAt: PRIS, appelJusquAt: ECHUE, appelContactId: "c1" },
        NOW,
      ),
    ).toBe(false);
  });
  it("régime INCONNU : masqué, même avec issue acceptée et appel pris", async () => {
    h.lignes = [
      ligne({ regime: "regime_futur", rappelPersonneIssue: "acceptee", appelPrisAt: PRIS }),
    ];
    expect(await champs()).toEqual(CACHE);
    const [d] = await lireDemandesPourEspace("a1", NOW);
    expect(JSON.stringify(d)).not.toContain("camille@exemple.invalid");
  });
});

describe("lecture de l'espace : la ligne porte le régime appel", () => {
  it("régime et dates rendus tels quels à etatRappel", async () => {
    const JUSQU = new Date("2026-12-18T14:00:00Z");
    h.lignes = [
      ligne({
        regime: "appel_v4",
        appelPrisAt: PRIS,
        appelJusquAt: JUSQU,
        appelEtat: "option",
        gardeJusquAt: JUSQU,
      }),
    ];
    const [d] = await lireDemandesPourEspace("a1", NOW);
    expect(d!.ligne).toMatchObject({
      regime: "appel_v4",
      appelPrisAt: PRIS,
      appelJusquAt: JUSQU,
      appelEtat: "option",
      gardeJusquAt: JUSQU,
    });
  });
});

describe("lecture de l'espace : e-mail non remis sur une offre appel_v4", () => {
  it("lu pour une ligne appel_v4 dont gardeJusquAt est à venir, pas si échue", async () => {
    h.rebonds = ["d:d1"];
    h.lignes = [ligne({ regime: "appel_v4", gardeJusquAt: AVANT_LIMITE })];
    expect((await lireDemandesPourEspace("a1", NOW))[0]!.emailNonRemis).toBe(true);
    h.lignes = [ligne({ regime: "appel_v4", gardeJusquAt: ECHUE })];
    expect((await lireDemandesPourEspace("a1", NOW))[0]!.emailNonRemis).toBe(false);
  });
});
