import { describe, it, expect, vi } from "vitest";
import {
  construireListeValidee,
  seedGeoPanelQuestions,
  seedGeoPanelActif,
  seedPilotageSeoMode,
  CLE_QUESTIONS_PANEL,
} from "./seed-geo-panel-questions";
import { modeDepuisValeur } from "../../../src/server/seo-pilotage/interrupteur";
import { listeValidee } from "../../../src/server/content-gen/seo/panel-geo/panel-questions";

function prismaSimule(existante: unknown) {
  const findUnique = vi.fn().mockResolvedValue(existante);
  const create = vi.fn().mockResolvedValue({});
  const update = vi.fn();
  const upsert = vi.fn();
  const deleteFn = vi.fn();
  return {
    prisma: { contentGenConfig: { findUnique, create, update, upsert, delete: deleteFn } } as never,
    findUnique,
    create,
    update,
    upsert,
    deleteFn,
  };
}

describe("construireListeValidee", () => {
  const liste = construireListeValidee();
  it("validée, version datée, 30 questions", () => {
    expect(liste.validee).toBe(true);
    expect(liste.version).toBe("2026-11-29");
    expect(liste.questions).toHaveLength(30);
  });
  it("identifiants uniques et aucune question ne contient Grenoble", () => {
    expect(new Set(liste.questions.map((q) => q.id)).size).toBe(30);
    expect(liste.questions.some((q) => /grenoble/i.test(q.texte))).toBe(false);
  });
  it("est acceptée par le lecteur du panel", () => {
    expect(listeValidee(liste)).not.toBeNull();
  });
});

describe("seedGeoPanelQuestions", () => {
  it("crée la clé si absente", async () => {
    const s = prismaSimule(null);
    expect(await seedGeoPanelQuestions(s.prisma)).toBe(true);
    expect(s.create).toHaveBeenCalledOnce();
    expect(s.create.mock.calls[0]?.[0].data.key).toBe(CLE_QUESTIONS_PANEL);
  });
  it("n'écrase rien si la clé existe déjà", async () => {
    const s = prismaSimule({ key: CLE_QUESTIONS_PANEL });
    expect(await seedGeoPanelQuestions(s.prisma)).toBe(false);
    expect(s.create).not.toHaveBeenCalled();
    expect(s.update).not.toHaveBeenCalled();
    expect(s.upsert).not.toHaveBeenCalled();
    expect(s.deleteFn).not.toHaveBeenCalled();
  });
});

describe("seedGeoPanelActif", () => {
  it("crée geo_panel = { actif: true } si absente", async () => {
    const s = prismaSimule(null);
    expect(await seedGeoPanelActif(s.prisma)).toBe(true);
    const data = s.create.mock.calls[0]?.[0].data;
    expect(data.key).toBe("geo_panel");
    expect(data.value).toEqual({ actif: true });
  });
  it("ne rallume pas une clé présente avec actif:false", async () => {
    const s = prismaSimule({ key: "geo_panel", value: { actif: false } });
    expect(await seedGeoPanelActif(s.prisma)).toBe(false);
    expect(s.create).not.toHaveBeenCalled();
    expect(s.update).not.toHaveBeenCalled();
    expect(s.upsert).not.toHaveBeenCalled();
  });
});

describe("seedPilotageSeoMode", () => {
  it("crée pilotage_seo = { mode: proposition } si absente", async () => {
    const s = prismaSimule(null);
    expect(await seedPilotageSeoMode(s.prisma)).toBe(true);
    const data = s.create.mock.calls[0]?.[0].data;
    expect(data.key).toBe("pilotage_seo");
    expect(modeDepuisValeur(data.value)).toBe("proposition");
  });
  it("n'écrase pas un mode déjà choisi (observation)", async () => {
    const s = prismaSimule({ key: "pilotage_seo", value: { mode: "observation" } });
    expect(await seedPilotageSeoMode(s.prisma)).toBe(false);
    expect(s.create).not.toHaveBeenCalled();
    expect(s.update).not.toHaveBeenCalled();
    expect(s.upsert).not.toHaveBeenCalled();
  });
});
