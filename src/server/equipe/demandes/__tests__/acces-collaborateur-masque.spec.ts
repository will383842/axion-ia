// @vitest-environment node
// Export (art. 15) de l'apporteur : MÊME masque que l'espace, régime inconnu compris.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lignes: [] as Array<Record<string, unknown>> }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { accesDemandesContact: "k" },
  interrupteurEquipeActif: async () => true,
}));
vi.mock("@/server/rgpd/ecarter-au-lieu-d-effacer", () => ({
  ecarterPourDemandeEffacement: vi.fn(),
}));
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
  },
}));

import { lireAccesDemandesContact } from "../acces-collaborateur";

const PRIS = new Date("2026-12-18T10:00:00Z");
const NOW = new Date("2026-12-18T12:00:00Z");
const AVANT_LIMITE = new Date("2026-12-18T14:00:00Z");
const A_LHEURE = NOW;
const ligne = (p: Record<string, unknown>) => ({
  submissionId: "s1",
  creeAt: new Date("2026-12-18T09:00:00Z"),
  informe: "avec_coordonnees",
  rappelSouhaite: true,
  rappelPersonneAt: null,
  rappelPersonneIssue: null,
  secondEssaiAt: null,
  secondEssaiIssue: null,
  regime: null,
  repriseAt: null,
  appelPrisAt: null,
  appelJusquAt: null,
  appelContactId: null,
  transmiseAt: new Date("2026-12-18T09:01:00Z"),
  issue: "en_cours",
  ...p,
});
const NOMINATIF = [
  "Camille Démo",
  "0600000000",
  "camille@exemple.invalid",
  "Mon message",
  "Villefictive",
];
const export_ = async (p: Record<string, unknown>) => {
  h.lignes = [ligne(p)];
  return JSON.stringify(await lireAccesDemandesContact("a1", NOW, null));
};

beforeEach(() => {
  h.lignes = [];
});

describe("export de l'apporteur : masque par régime", () => {
  it("sans régime : tout est exporté, comportement inchangé", async () => {
    const j = await export_({});
    for (const v of NOMINATIF) expect(j).toContain(v);
  });
  it("garde_v3 : rien de nominatif avant l'acceptation, tout après", async () => {
    const avant = await export_({ regime: "garde_v3" });
    for (const v of NOMINATIF) expect(avant).not.toContain(v);
    const apres = await export_({ regime: "garde_v3", rappelPersonneIssue: "acceptee" });
    for (const v of NOMINATIF) expect(apres).toContain(v);
  });
  it("appel_v4 : masqué sans appel pris, exporté appel pris", async () => {
    for (const v of NOMINATIF) expect(await export_({ regime: "appel_v4" })).not.toContain(v);
    const pris = await export_({
      regime: "appel_v4",
      appelPrisAt: PRIS,
      appelJusquAt: AVANT_LIMITE,
    });
    for (const v of NOMINATIF) expect(pris).toContain(v);
  });
  it("appel_v4 : exactement à l'heure ou échu sans contact, ou sans heure : masqué", async () => {
    for (const p of [
      { appelPrisAt: PRIS, appelJusquAt: A_LHEURE },
      { appelPrisAt: PRIS, appelJusquAt: new Date("2026-12-18T11:00:00Z") },
      { appelPrisAt: PRIS },
      { appelPrisAt: PRIS, appelJusquAt: AVANT_LIMITE, repriseAt: PRIS },
    ]) {
      const j = await export_({ regime: "appel_v4", ...p });
      for (const v of NOMINATIF) expect(j).not.toContain(v);
    }
  });
  it("appel_v4 : contact posé, visible même après l'heure ; reprise : masqué", async () => {
    const p = { regime: "appel_v4", appelPrisAt: PRIS, appelJusquAt: A_LHEURE };
    const j = await export_({ ...p, appelContactId: "c1" });
    for (const v of NOMINATIF) expect(j).toContain(v);
    const r = await export_({ ...p, appelContactId: "c1", repriseAt: NOW });
    for (const v of NOMINATIF) expect(r).not.toContain(v);
  });
  it("demande terminée ou reprise : plus aucune coordonnée dans l'export, même sans régime", async () => {
    for (const p of [
      { issue: "gagnee" },
      { calendlyEventId: "ev1" },
      { relancesMotif: "visio" },
      { relance2At: PRIS, rappelPersonneAt: PRIS },
      { repriseAt: NOW, repriseMotif: "garde_echue" },
    ]) {
      const j = await export_(p);
      for (const v of NOMINATIF) expect(j).not.toContain(v);
    }
  });
  it("régime INCONNU : rien de nominatif, même appel pris et issue acceptée", async () => {
    const j = await export_({
      regime: "regime_futur",
      appelPrisAt: PRIS,
      rappelPersonneIssue: "acceptee",
    });
    for (const v of NOMINATIF) expect(j).not.toContain(v);
  });
});
