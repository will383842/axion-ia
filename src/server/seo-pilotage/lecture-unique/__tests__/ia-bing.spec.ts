import { describe, expect, it } from "vitest";
import {
  JOURS_INDEXNOW,
  JOURS_ROBOTS,
  LIMITE_LIGNES,
  PEREMPTION_BING_JOURS,
  construireBingSemaines,
  construireIndexNowJours,
  construireRobotsIa,
  lireBingSemaines,
  lireIndexNowJours,
  lireRobotsIa,
} from "../ia-bing";

const MAINTENANT = new Date("2026-12-07T10:00:00.000Z");
const d = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

describe("construireRobotsIa", () => {
  it("sans ligne : vide et périmé, jamais un zéro (jours sans relevé = NaN)", () => {
    const r = construireRobotsIa([], MAINTENANT);
    expect(r.etat).toBe("vide");
    expect(r.perime).toBe(true);
    expect(r.jours).toHaveLength(JOURS_ROBOTS);
    expect(r.parJour.every(Number.isNaN)).toBe(true);
    expect(r.dernierReleve).toBeNull();
  });

  it("additionne par jour et par robot, trie, ignore le jour en cours et l'hors-fenêtre", () => {
    const r = construireRobotsIa(
      [
        { date: d("2026-12-06"), robot: "GPTBot", famille: "entrainement", nombre: 10 },
        { date: d("2026-12-06"), robot: "ClaudeBot", famille: "entrainement", nombre: 4 },
        { date: d("2026-12-05"), robot: "GPTBot", famille: "entrainement", nombre: 6 },
        { date: d("2026-12-07"), robot: "GPTBot", famille: "entrainement", nombre: 99 },
        { date: d("2026-01-01"), robot: "GPTBot", famille: "entrainement", nombre: 99 },
      ],
      MAINTENANT,
    );
    expect(r.etat).toBe("ok");
    expect(r.total).toBe(20);
    expect(r.parRobot.map((x) => [x.robot, x.total])).toEqual([
      ["GPTBot", 16],
      ["ClaudeBot", 4],
    ]);
    expect(r.parJour.at(-1)).toBe(14);
    expect(r.dernierReleve).toBe("2026-12-06");
    expect(r.perime).toBe(false);
  });

  it("dernier relevé de plus de 2 jours : périmé", () => {
    const r = construireRobotsIa(
      [{ date: d("2026-12-01"), robot: "GPTBot", famille: "recherche", nombre: 1 }],
      MAINTENANT,
    );
    expect(r.perime).toBe(true);
    expect(r.etat).toBe("ok");
  });
});

describe("construireBingSemaines", () => {
  it("vide : pas de semaine, périmé", () => {
    const r = construireBingSemaines([], MAINTENANT);
    expect(r.etat).toBe("vide");
    expect(r.perime).toBe(true);
    expect(r.pages).toEqual([]);
  });

  it("somme par semaine, position pondérée, position nulle sans impression", () => {
    const r = construireBingSemaines(
      [
        { semaine: d("2026-11-23"), page: "/a", clics: 1, impressions: 10, positionSum: 50 },
        { semaine: d("2026-11-30"), page: "/a", clics: 3, impressions: 20, positionSum: 100 },
        { semaine: d("2026-11-30"), page: "/b", clics: 5, impressions: 0, positionSum: 0 },
      ],
      MAINTENANT,
    );
    expect(r.semaines).toEqual(["2026-11-23", "2026-11-30"]);
    expect(r.clics).toEqual([1, 8]);
    expect(r.impressions).toEqual([10, 20]);
    expect(r.pages.map((p) => p.page)).toEqual(["/b", "/a"]);
    expect(r.pages[0]!.position).toBeNull();
    expect(r.pages[1]!.position).toBe(5);
    expect(r.perime).toBe(false);
  });

  it("dernière semaine trop ancienne : périmé", () => {
    const r = construireBingSemaines(
      [{ semaine: d("2026-10-05"), page: "/a", clics: 1, impressions: 1, positionSum: 1 }],
      MAINTENANT,
    );
    expect(r.perime).toBe(true);
  });
});

describe("construireBingSemaines : seuil de péremption et trous", () => {
  const ligne = (semaine: string) => ({
    semaine: d(semaine),
    page: "/a",
    clics: 1,
    impressions: 1,
    positionSum: 1,
  });
  it("le seuil est fixé : 21 jours depuis le lundi de la dernière semaine (14 j × 2 hebdomadaires + 7 j de semaine)", () => {
    expect(PEREMPTION_BING_JOURS).toBe(21);
    // MAINTENANT = 2026-12-07 : 21 jours → pas périmé ; 22 jours → périmé.
    expect(construireBingSemaines([ligne("2026-11-16")], MAINTENANT).perime).toBe(false);
    expect(construireBingSemaines([ligne("2026-11-15")], MAINTENANT).perime).toBe(true);
  });
  it("une semaine absente entre deux relevées est une coupure (NaN), pas deux points reliés", () => {
    const r = construireBingSemaines([ligne("2026-11-09"), ligne("2026-11-23")], MAINTENANT);
    expect(r.semaines).toEqual(["2026-11-09", "2026-11-16", "2026-11-23"]);
    expect(r.clics[0]).toBe(1);
    expect(Number.isNaN(r.clics[1]!)).toBe(true);
    expect(Number.isNaN(r.impressions[1]!)).toBe(true);
    expect(r.clics[2]).toBe(1);
  });
});

describe("limite de lignes", () => {
  it("à la limite : tronque vrai, et lecture triée du plus récent (rien d'arbitraire)", async () => {
    const args: Array<{ orderBy?: unknown }> = [];
    const plein = (n: number) => ({
      findMany: async (a: { orderBy?: unknown }) => {
        args.push(a);
        return Array.from({ length: n }, () => ({
          semaine: d("2026-11-30"),
          page: "/a",
          clics: 1,
          impressions: 1,
          positionSum: 1,
        }));
      },
    });
    expect(
      (await lireBingSemaines({ bingPageSemaine: plein(LIMITE_LIGNES) }, MAINTENANT))?.tronque,
    ).toBe(true);
    expect((await lireBingSemaines({ bingPageSemaine: plein(3) }, MAINTENANT))?.tronque).toBe(
      false,
    );
    expect(args[0]!.orderBy).toEqual({ semaine: "desc" });
  });
});

describe("construireIndexNowJours", () => {
  it("dernier envoi : le dernier jour avec un envoi parti (les échecs ne comptent pas)", () => {
    const r = construireIndexNowJours(
      [
        { timestamp: new Date("2026-11-20T08:00:00Z"), level: "info" },
        { timestamp: new Date("2026-12-06T09:00:00Z"), level: "error" },
      ],
      MAINTENANT,
    );
    expect(r.dernierEnvoi).toBe("2026-11-20");
    expect(construireIndexNowJours([], MAINTENANT).dernierEnvoi).toBeNull();
  });

  it("compte les envois et les échecs par jour, aujourd'hui inclus", () => {
    const r = construireIndexNowJours(
      [
        { timestamp: new Date("2026-12-07T08:00:00Z"), level: "info" },
        { timestamp: new Date("2026-12-07T09:00:00Z"), level: "info" },
        { timestamp: new Date("2026-12-06T09:00:00Z"), level: "error" },
        { timestamp: new Date("2026-01-01T09:00:00Z"), level: "info" },
      ],
      MAINTENANT,
    );
    expect(r.jours).toHaveLength(JOURS_INDEXNOW);
    expect(r.jours.at(-1)).toBe("2026-12-07");
    expect(r.envois.at(-1)).toBe(2);
    expect(r.echecs.at(-2)).toBe(1);
    expect(r.totalEnvois).toBe(2);
    expect(r.totalEchecs).toBe(1);
    expect(r.etat).toBe("ok");
  });

  it("aucune ligne : « vide » (pas de relevé), pas un faux vert", () => {
    expect(construireIndexNowJours([], MAINTENANT).etat).toBe("vide");
  });
});

describe("lectures", () => {
  const boum = { findMany: async () => Promise.reject(new Error("base")) };
  it("une base illisible rend null (jamais 0)", async () => {
    expect(await lireRobotsIa({ robotIaJour: boum }, MAINTENANT)).toBeNull();
    expect(await lireBingSemaines({ bingPageSemaine: boum }, MAINTENANT)).toBeNull();
    expect(await lireIndexNowJours({ generationLog: boum }, MAINTENANT)).toBeNull();
  });

  it("interroge le bon journal et une fenêtre bornée", async () => {
    let arg: { where: Record<string, unknown> } | null = null;
    const faux = {
      findMany: async (a: { where: Record<string, unknown> }) => {
        arg = a;
        return [];
      },
    };
    const r = await lireIndexNowJours({ generationLog: faux }, MAINTENANT);
    expect(r?.etat).toBe("vide");
    expect(arg!.where.step).toBe("indexnow_ping");
  });
});
