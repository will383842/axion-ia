import { describe, expect, it, vi } from "vitest";

import { alertesSourcesTrafic } from "../alertes";
import { assemblerSemaine, fenetres, lireSourcesTrafic, totauxParSource } from "../releve";
import { classerSource } from "../sources";
import { lireAlertesSourcesTrafic, tacheSourcesTrafic } from "../tache";
import type { SemaineSources } from "../types";

const sem = (l: Array<[string, number]>): SemaineSources => ({
  debut: "2026-01-01",
  fin: "2026-01-07",
  lignes: l.map(([source, visites]) => ({
    source: source as never,
    visites,
    reservations: null,
    formulaires: null,
  })),
});

describe("classerSource", () => {
  it("reconnaît moteurs et IA", () => {
    expect(classerSource("Bing", "")).toBe("bing");
    expect(classerSource("", "https://fr.search.yahoo.com/x")).toBe("yahoo");
    expect(classerSource("DuckDuckGo", "")).toBe("ddg");
    expect(classerSource("", "https://www.qwant.com/")).toBe("qwant");
    expect(classerSource("Ecosia", "")).toBe("ecosia");
    expect(classerSource("", "https://chatgpt.com/c/x")).toBe("ia:chatgpt");
    expect(classerSource("", "https://www.bing.com/chat")).toBe("ia:copilot");
    expect(classerSource("Google", "")).toBeNull();
  });
});

describe("agrégation", () => {
  it("somme par source et distingue 0 de non lu", () => {
    const v = totauxParSource([
      { dimensions: ["Bing", ""], metrics: [3] },
      { dimensions: ["", "https://www.bing.com/"], metrics: [2] },
      { dimensions: ["Google", ""], metrics: [9] },
    ]);
    expect(v.get("bing")).toBe(5);
    const s = assemblerSemaine("a", "b", v, new Map(), null);
    expect(s.lignes[0]).toMatchObject({ visites: 5, reservations: 0, formulaires: null });
  });
  it("fenêtres de 7 jours contiguës finissant hier", () => {
    expect(fenetres(new Date("2026-01-15T10:00:00Z"))).toEqual([
      ["2026-01-08", "2026-01-14"],
      ["2026-01-01", "2026-01-07"],
    ]);
  });
});

describe("alertesSourcesTrafic", () => {
  it("alerte si qwant + ecosia montent de plus de 50 %", () => {
    const a = alertesSourcesTrafic(
      sem([
        ["qwant", 25],
        ["ecosia", 10],
      ]),
      sem([
        ["qwant", 10],
        ["ecosia", 10],
      ]),
    );
    expect(a.map((x) => x.cle)).toEqual(["sources-qwant-ecosia-hausse"]);
  });
  it("silence à +50 % pile, sous le plancher ou sans semaine précédente", () => {
    expect(alertesSourcesTrafic(sem([["qwant", 30]]), sem([["qwant", 25]]))).toEqual([]);
    expect(alertesSourcesTrafic(sem([["qwant", 9]]), sem([["qwant", 3]]))).toEqual([]);
    expect(alertesSourcesTrafic(sem([["qwant", 90]]), null)).toEqual([]);
  });
  it("alerte si une source IA chute, y compris disparue", () => {
    const a = alertesSourcesTrafic(
      sem([["ia:claude", 2]]),
      sem([
        ["ia:claude", 20],
        ["ia:chatgpt", 12],
      ]),
    );
    expect(a.map((x) => x.cle).sort()).toEqual([
      "sources-ia-chute-chatgpt",
      "sources-ia-chute-claude",
    ]);
    expect(alertesSourcesTrafic(sem([["ia:claude", 15]]), sem([["ia:claude", 20]]))).toEqual([]);
  });
});

describe("lireSourcesTrafic", () => {
  const reponse = (corps: unknown, ok = true): Response =>
    ({ ok, status: ok ? 200 : 500, json: async () => corps }) as unknown as Response;
  it("sans configuration : indisponible, sans appel", async () => {
    const appel = vi.fn();
    expect(await lireSourcesTrafic({}, appel)).toEqual({
      statut: "indisponible",
      raison: "plausible_non_configure",
    });
    expect(appel).not.toHaveBeenCalled();
  });
  it("erreur : motif fixe, sans la clé", async () => {
    const r = await lireSourcesTrafic(
      { PLAUSIBLE_API_KEY: "secret-xyz", PLAUSIBLE_SITE_ID: "s" },
      async () => reponse({}, false),
    );
    expect(JSON.stringify(r)).not.toContain("secret-xyz");
    expect(r.statut).toBe("indisponible");
  });
  it("lit deux semaines et les conversions", async () => {
    const appel = vi.fn(async () =>
      reponse({ results: [{ dimensions: ["Qwant", ""], metrics: [4] }] }),
    );
    const r = await lireSourcesTrafic(
      { PLAUSIBLE_API_KEY: "k", PLAUSIBLE_SITE_ID: "s", PLAUSIBLE_GOAL_RESERVATION: "Rdv" },
      appel,
    );
    expect(r.statut).toBe("ok");
    if (r.statut === "ok") {
      expect(r.courante.lignes[0]).toMatchObject({
        source: "qwant",
        reservations: 4,
        formulaires: null,
      });
      expect(r.precedente).not.toBeNull();
    }
    expect(appel).toHaveBeenCalledTimes(4);
  });
});

describe("tacheSourcesTrafic", () => {
  it("éteinte par défaut", async () => {
    const upsert = vi.fn();
    const r = await tacheSourcesTrafic({ prisma: { contentGenConfig: { upsert } } as never });
    expect(r).toEqual({ issue: "saute", motif: "sources_trafic_eteint" });
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe("lireAlertesSourcesTrafic", () => {
  const instantane = {
    calculeLe: "2026-01-12T10:00:00.000Z",
    courante: sem([["ia:claude", 2]]),
    precedente: sem([["ia:claude", 20]]),
  };
  const base = () => ({
    contentGenConfig: { findUnique: vi.fn(async () => ({ value: instantane })) },
  });
  const allume = { SOURCES_TRAFIC_ENABLED: "true" };
  it("éteinte : aucune lecture", async () => {
    const b = base();
    expect(await lireAlertesSourcesTrafic(b as never, new Date("2026-01-13"), {})).toEqual([]);
    expect(b.contentGenConfig.findUnique).not.toHaveBeenCalled();
  });
  it("alerte sur un instantané récent, se tait sur un instantané périmé", async () => {
    const a = await lireAlertesSourcesTrafic(base() as never, new Date("2026-01-13"), allume);
    expect(a.map((x) => x.cle)).toEqual(["sources-ia-chute-claude"]);
    expect(a[0]?.repetitionS).toBe(7 * 24 * 3600);
    expect(await lireAlertesSourcesTrafic(base() as never, new Date("2026-02-13"), allume)).toEqual(
      [],
    );
  });
});
