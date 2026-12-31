import { describe, expect, it, vi } from "vitest";

import {
  agregerJoursObjectifs,
  agregerObjectifs,
  completerJoursObjectifs,
  fenetreDeJours,
  lireObjectifs28j,
  listeObjectifs,
  objectifsDeLInstantane,
} from "../plausible";
import { CLE_INSTANTANE_SOURCES_SITE, objectifsActifs, tacheSourcesSite } from "../tache";

const reponse = (corps: unknown, ok = true): Response =>
  ({ ok, status: ok ? 200 : 500, json: async () => corps }) as unknown as Response;
const ENV = {
  PLAUSIBLE_API_KEY: "secret-xyz",
  PLAUSIBLE_SITE_ID: "site",
  PLAUSIBLE_GOALS: "Rendez-vous, Choix appel ,Rendez-vous",
};

describe("listeObjectifs : objectifs au pluriel", () => {
  it("sépare par virgule, retire blancs et doublons, garde l'ordre", () => {
    expect(listeObjectifs(ENV)).toEqual(["Rendez-vous", "Choix appel"]);
  });
  it("retombe sur l'objectif unique historique", () => {
    expect(listeObjectifs({ PLAUSIBLE_GOAL_CONVERSION: "Contact" })).toEqual(["Contact"]);
    expect(listeObjectifs({})).toEqual([]);
  });
  it("borné à 12 objectifs", () => {
    const n = Array.from({ length: 30 }, (_, i) => `o${i}`).join(",");
    expect(listeObjectifs({ PLAUSIBLE_GOALS: n })).toHaveLength(12);
  });
});

describe("agregerObjectifs : page d'arrivée × objectif × canal", () => {
  const rows = [
    { dimensions: ["/fr/a?x=1", "Rendez-vous", "Google"], metrics: [4] },
    { dimensions: ["/fr/a", "Rendez-vous", "ChatGPT"], metrics: [2] },
    { dimensions: ["/fr/a", "Rendez-vous", "Direct / None"], metrics: [1] },
    { dimensions: ["/fr/a", "Rendez-vous", "Facebook"], metrics: [3] },
    { dimensions: ["/fr/a", "Choix appel", "Bing"], metrics: [5] },
    { dimensions: ["/fr/a", "Objectif inconnu", "Google"], metrics: [99] },
    { dimensions: ["", "Rendez-vous", "Google"], metrics: [99] },
  ];
  it("ventile par canal, ignore les objectifs non demandés et les pages illisibles", () => {
    const l = agregerObjectifs(rows, ["Rendez-vous", "Choix appel"]);
    expect(l).toHaveLength(2);
    expect(l.find((x) => x.objectif === "Rendez-vous")).toMatchObject({
      page: "/fr/a",
      google: 4,
      ia: 2,
      direct: 1,
      autres: 3,
      bing: 0,
      conversions: 10,
    });
    expect(l.find((x) => x.objectif === "Choix appel")).toMatchObject({ bing: 5, conversions: 5 });
  });
  it("série par jour : somme par jour et objectif, jours mal formés écartés", () => {
    const j = agregerJoursObjectifs(
      [
        { dimensions: ["2026-12-02", "Rendez-vous"], metrics: [1] },
        { dimensions: ["2026-12-01", "Rendez-vous"], metrics: [2] },
        { dimensions: ["2026-12-01", "Rendez-vous"], metrics: [3] },
        { dimensions: ["pas-un-jour", "Rendez-vous"], metrics: [9] },
      ],
      ["Rendez-vous"],
    );
    expect(j).toEqual([
      { jour: "2026-12-01", objectif: "Rendez-vous", conversions: 5 },
      { jour: "2026-12-02", objectif: "Rendez-vous", conversions: 1 },
    ]);
  });
});

describe("jours sans visiteur : zéros explicites", () => {
  it("fenetreDeJours : 28 dates consécutives se terminant à la date donnée", () => {
    const f = fenetreDeJours("2026-12-08");
    expect(f).toHaveLength(28);
    expect(f[27]).toBe("2026-12-08");
    expect(f[0]).toBe("2026-11-11");
  });
  it("un jour absent de la réponse Plausible vaut 0 et garde sa place ; hors fenêtre écarté", () => {
    const f = fenetreDeJours("2026-12-03", 3); // 01, 02, 03
    const j = completerJoursObjectifs(
      [
        { jour: "2026-12-01", objectif: "R", conversions: 4 },
        { jour: "2026-12-03", objectif: "R", conversions: 2 },
        { jour: "2026-10-01", objectif: "R", conversions: 9 },
      ],
      ["R"],
      f,
    );
    expect(j.map((x) => x.conversions)).toEqual([4, 0, 2]);
    expect(j.map((x) => x.jour)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
  });
});

describe("lireObjectifs28j", () => {
  it("clé absente ou aucun objectif → indisponible, SANS appel réseau", async () => {
    const appel = vi.fn();
    expect(await lireObjectifs28j({}, appel)).toEqual({
      statut: "indisponible",
      raison: "plausible_non_configure",
    });
    expect(
      await lireObjectifs28j({ PLAUSIBLE_API_KEY: "k", PLAUSIBLE_SITE_ID: "s" }, appel),
    ).toEqual({ statut: "indisponible", raison: "objectifs_non_configures" });
    expect(appel).not.toHaveBeenCalled();
  });
  it("deux requêtes 28 j filtrées sur les objectifs ; la clé n'apparaît que dans l'en-tête", async () => {
    const appel = vi
      .fn()
      .mockResolvedValueOnce(
        reponse({ results: [{ dimensions: ["/fr/a", "Rendez-vous", "Google"], metrics: [4] }] }),
      )
      .mockResolvedValueOnce(
        reponse({ results: [{ dimensions: ["2026-12-01", "Rendez-vous"], metrics: [4] }] }),
      );
    const r = await lireObjectifs28j(ENV, appel, () => new Date("2026-12-08T10:00:00Z"));
    expect(appel).toHaveBeenCalledTimes(2);
    const c1 = JSON.parse(appel.mock.calls[0]![1].body);
    const c2 = JSON.parse(appel.mock.calls[1]![1].body);
    expect(c1).toMatchObject({
      date_range: "28d",
      metrics: ["visitors"],
      dimensions: ["visit:entry_page", "event:goal", "visit:source"],
      filters: [["is", "event:goal", ["Rendez-vous", "Choix appel"]]],
    });
    expect(c2).toMatchObject({
      dimensions: ["time:day", "event:goal"],
      date_range: ["2026-11-11", "2026-12-08"],
    });
    expect(JSON.stringify(c1)).not.toContain("secret-xyz");
    expect(r.statut).toBe("ok");
    if (r.statut === "ok") {
      expect(r.lignes[0]).toMatchObject({ page: "/fr/a", objectif: "Rendez-vous", conversions: 4 });
      // 2 objectifs × 28 jours ; seul le jour lu est non nul : un point par jour et par objectif.
      expect(r.jours).toHaveLength(56);
      expect(r.jours?.filter((j) => j.conversions === 0)).toHaveLength(55);
      expect(r.tronque).toBe(false);
    }
  });
  it("requête 1 en échec → indisponible (motif fixe, sans la clé) ; requête 2 en échec → jours null, jamais 0", async () => {
    const ko = vi.fn().mockResolvedValue(reponse({}, false));
    const r1 = await lireObjectifs28j(ENV, ko);
    expect(r1).toMatchObject({ statut: "indisponible", raison: "plausible_injoignable" });
    // La raison exacte est gardée, en code fermé.
    expect(r1).toHaveProperty("detail", expect.stringMatching(/^http_\d{3}$/));
    expect(JSON.stringify(r1)).not.toContain("secret");
    const appel = vi
      .fn()
      .mockResolvedValueOnce(
        reponse({ results: [{ dimensions: ["/fr/a", "Rendez-vous", "Google"], metrics: [1] }] }),
      )
      .mockResolvedValueOnce(reponse({}, false));
    const r2 = await lireObjectifs28j(ENV, appel);
    expect(r2.statut === "ok" && r2.jours).toBeNull();
  });
  it("limite de lignes atteinte → tronque", async () => {
    const lignes = Array.from({ length: 1000 }, (_, i) => ({
      dimensions: [`/fr/p${i}`, "Rendez-vous", "Google"],
      metrics: [1],
    }));
    const appel = vi
      .fn()
      .mockResolvedValueOnce(reponse({ results: lignes }))
      .mockResolvedValueOnce(reponse({ results: [] }));
    const r = await lireObjectifs28j(ENV, appel);
    expect(r.statut === "ok" && r.tronque).toBe(true);
    expect(r.statut === "ok" && r.lignes.length).toBe(300);
  });
});

describe("objectifsDeLInstantane", () => {
  it("absent ou ancien instantané → indisponible, jamais zéro", () => {
    expect(objectifsDeLInstantane({})).toEqual({
      statut: "indisponible",
      raison: "objectifs_non_releves",
    });
    expect(objectifsDeLInstantane(null)).toMatchObject({ statut: "indisponible" });
  });
});

describe("interrupteur PROSPECTS_OBJECTIFS_ENABLED : ÉTEINT par défaut", () => {
  it("seul « true » exact l'allume", () => {
    expect(objectifsActifs({})).toBe(false);
    for (const v of ["1", "TRUE", " true", "oui", "false"]) {
      expect(objectifsActifs({ PROSPECTS_OBJECTIFS_ENABLED: v })).toBe(false);
    }
    expect(objectifsActifs({ PROSPECTS_OBJECTIFS_ENABLED: "true" })).toBe(true);
  });
  it("éteint : la tâche n'écrit aucun champ objectifs28j et ne fait aucune requête objectifs", async () => {
    const anciens = { ...process.env };
    try {
      process.env["SOURCES_SITE_ENABLED"] = "true";
      delete process.env["PROSPECTS_OBJECTIFS_ENABLED"];
      delete process.env["PLAUSIBLE_API_KEY"];
      const upsert = vi.fn().mockResolvedValue({});
      await tacheSourcesSite({
        prisma: {
          contentGenConfig: { upsert },
          gscPageJour: { groupBy: vi.fn().mockResolvedValue([]) },
          seoModification: { findMany: vi.fn().mockResolvedValue([]) },
        } as never,
        maintenant: new Date("2026-12-08T10:00:00Z"),
      }).catch(() => undefined);
      const appels = upsert.mock.calls.filter(
        (c) => (c[0] as { where: { key: string } }).where.key === CLE_INSTANTANE_SOURCES_SITE,
      );
      expect(appels.length).toBe(1);
      expect((appels[0]![0] as { update: { value: object } }).update.value).not.toHaveProperty(
        "objectifs28j",
      );
    } finally {
      process.env = anciens;
    }
  });
});
