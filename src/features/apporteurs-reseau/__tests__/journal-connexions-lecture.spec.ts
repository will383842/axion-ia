// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  count: vi.fn(),
  findMany: vi.fn(),
  findFirst: vi.fn(),
  signaler: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurConnexion: { count: m.count, findMany: m.findMany, findFirst: m.findFirst },
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: m.signaler }));

import {
  DEBUT_SUIVI_CONNEXIONS,
  LIGNES_PAR_PAGE,
  lireConnexions,
  resumeConnexions,
} from "../journal-connexions-lecture";

const ID = "8a1c2f3e-1111-4222-8333-444455556666";

beforeEach(() => {
  vi.resetAllMocks();
  m.count.mockResolvedValue(0);
  m.findMany.mockResolvedValue([]);
  m.findFirst.mockResolvedValue(null);
});

describe("lireConnexions", () => {
  it("trie du plus récent au plus ancien, 50 par page, sans l'empreinte d'IP", async () => {
    await lireConnexions(ID, { page: 3 });
    const arg = m.findMany.mock.calls[0]?.[0];
    expect(arg.orderBy).toEqual({ debutAt: "desc" });
    expect(arg.take).toBe(LIGNES_PAR_PAGE);
    expect(arg.skip).toBe(2 * LIGNES_PAR_PAGE);
    expect(arg.select.ipHash).toBeUndefined();
    expect(JSON.stringify(arg.select)).not.toMatch(/ip/i);
  });

  it("masque les ouvertures automatiques par défaut, et les montre sur demande", async () => {
    await lireConnexions(ID);
    expect(m.findMany.mock.calls[0]?.[0].where).toEqual({ apporteurId: ID, automatique: false });
    m.findMany.mockClear();
    await lireConnexions(ID, { avecAutomatiques: true });
    expect(m.findMany.mock.calls[0]?.[0].where).toEqual({ apporteurId: ID });
  });

  it("calcule le nombre de pages", async () => {
    m.count.mockResolvedValue(101);
    const r = await lireConnexions(ID);
    expect(r.indisponible).toBe(false);
    if (!r.indisponible) expect(r.totalPages).toBe(3);
  });

  it("table absente (P2021) : indisponible, jamais une exception, et pas « vide »", async () => {
    m.count.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const r = await lireConnexions(ID);
    expect(r).toEqual({ indisponible: true });
  });

  it("autre panne : signalée, indisponible, jamais propagée", async () => {
    m.count.mockRejectedValue(new Error("boum"));
    expect(await lireConnexions(ID)).toEqual({ indisponible: true });
    expect(m.signaler).toHaveBeenCalledTimes(1);
  });

  it("identifiant mal formé : aucune requête", async () => {
    const r = await lireConnexions("pas-un-uuid");
    expect(m.findMany).not.toHaveBeenCalled();
    expect(r.indisponible).toBe(false);
  });
});

describe("resumeConnexions", () => {
  it("sans aucune ligne : pas de dernière connexion, début du suivi par défaut", async () => {
    const r = await resumeConnexions(ID);
    expect(r).toMatchObject({
      indisponible: false,
      derniere: null,
      visites30j: 0,
      echecs7j: 0,
      debutSuivi: DEBUT_SUIVI_CONNEXIONS,
    });
  });

  it("la dernière connexion exclut les ouvertures automatiques", async () => {
    await resumeConnexions(ID);
    const where = m.findFirst.mock.calls[0]?.[0].where;
    expect(where).toMatchObject({ evenement: "ouverture", automatique: false });
  });

  it("table absente : indisponible", async () => {
    m.findFirst.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    expect(await resumeConnexions(ID)).toEqual({ indisponible: true });
  });
});
