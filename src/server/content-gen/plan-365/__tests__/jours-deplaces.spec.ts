import { describe, expect, it } from "vitest";
import {
  appliquerJoursDeplaces,
  avecDeplacement,
  JOURS_DEPLACES_MAX,
  lireJoursDeplaces,
  lireJoursDeplacesDetail,
  sujetsLeJour,
  validerDeplacement,
} from "../jours-deplaces";
import { sujetsDus } from "../plan-365";
import type { SujetPlan365 } from "../types";

function sujet(n: number, jour: string, extra: Partial<SujetPlan365> = {}): SujetPlan365 {
  return {
    n,
    jourCible: jour,
    id: `C${String(n).padStart(3, "0")}`,
    question: `Sujet ${n} ?`,
    motCle: `mot ${n}`,
    intention: "information",
    modele: "guide",
    cta: "diagnostic",
    cible: "PME",
    secteurSlug: null,
    activiteSlug: null,
    titreDate: false,
    ...extra,
  };
}
const PLAN = [sujet(1, "2026-12-21"), sujet(2, "2026-12-22"), sujet(3, "2026-12-23")];
const AUCUN = new Set<string>();

describe("lireJoursDeplaces", () => {
  it("valeur absente ou illisible → carte vide", () => {
    for (const v of [undefined, null, 12, "x", [], {}, { v: 1 }, { v: 1, jours: [] }]) {
      expect(lireJoursDeplaces(v, PLAN).size).toBe(0);
    }
  });
  it("lit les entrées valides", () => {
    const m = lireJoursDeplaces({ v: 1, jours: { C001: "2027-01-05" } }, PLAN);
    expect(m.get("C001")).toBe("2027-01-05");
  });
  it("ignore id inconnu et date non calendaire", () => {
    const m = lireJoursDeplaces(
      { v: 1, jours: { ZZZ9: "2027-01-05", C001: "2027-02-30", C002: "2027-1-5", C003: 12 } },
      PLAN,
    );
    expect(m.size).toBe(0);
  });
  it("v ≠ 1 → carte vide avec raison", () => {
    const r = lireJoursDeplacesDetail({ v: 2, jours: { C001: "2027-01-05" } }, PLAN);
    expect(r.jours.size).toBe(0);
    expect(r.raison).toBeTruthy();
  });
  it("601 entrées → carte vide entière, jamais de demi-lecture", () => {
    const jours: Record<string, string> = {};
    const grand = Array.from({ length: JOURS_DEPLACES_MAX + 1 }, (_, i) =>
      sujet(i + 1, "2026-12-21"),
    );
    for (const s of grand) jours[s.id] = "2027-01-05";
    const r = lireJoursDeplacesDetail({ v: 1, jours }, grand);
    expect(r.jours.size).toBe(0);
    expect(r.raison).toBeTruthy();
  });
});

describe("appliquerJoursDeplaces", () => {
  it("carte vide → le MÊME tableau", () => {
    expect(appliquerJoursDeplaces(PLAN, new Map())).toBe(PLAN);
    expect(appliquerJoursDeplaces(PLAN, lireJoursDeplaces(undefined, PLAN))).toBe(PLAN);
  });
  it("remplace seulement les ids concernés, ordre inchangé", () => {
    const eff = appliquerJoursDeplaces(PLAN, new Map([["C002", "2027-01-05"]]));
    expect(eff.map((s) => s.id)).toEqual(["C001", "C002", "C003"]);
    expect(eff[1]?.jourCible).toBe("2027-01-05");
    expect(eff[0]).toBe(PLAN[0]);
    expect(PLAN[1]?.jourCible).toBe("2026-12-22");
  });
});

describe("sujetsDus sur plan effectif", () => {
  const eff = (m: [string, string][]) => appliquerJoursDeplaces(PLAN, new Map(m));
  it("déplacé plus tard : pas dû avant, dû le jour même", () => {
    const plan = eff([["C001", "2026-12-25"]]);
    expect(sujetsDus(plan, "2026-12-24", AUCUN).map((s) => s.id)).toEqual(["C002", "C003"]);
    expect(sujetsDus(plan, "2026-12-25", AUCUN).map((s) => s.id)).toEqual(["C002", "C003", "C001"]);
  });
  it("déplacé plus tôt : dû à la nouvelle date", () => {
    const plan = eff([["C003", "2026-12-21"]]);
    expect(sujetsDus(plan, "2026-12-21", AUCUN).map((s) => s.id)).toEqual(["C001", "C003"]);
  });
  it("aucun déplacement : tri identique", () => {
    expect(sujetsDus(eff([]), "2026-12-30", AUCUN)).toEqual(sujetsDus(PLAN, "2026-12-30", AUCUN));
  });
});

describe("validerDeplacement", () => {
  const s = PLAN[0]!;
  const base = { sujet: s, aujourdhui: "2026-12-20", dejaEnfile: false };
  it("accepte demain et +366 j", () => {
    expect(validerDeplacement({ ...base, nouveauJour: "2026-12-21" }).ok).toBe(true);
    expect(validerDeplacement({ ...base, nouveauJour: "2027-12-21" }).ok).toBe(true);
  });
  it("refuse passé, aujourd'hui, +367 j", () => {
    for (const j of ["2026-12-19", "2026-12-20", "2027-12-22"]) {
      expect(validerDeplacement({ ...base, nouveauJour: j }).ok).toBe(false);
    }
  });
  it("refuse sujet inconnu et déjà enfilé", () => {
    expect(validerDeplacement({ ...base, sujet: undefined, nouveauJour: "2026-12-25" }).ok).toBe(
      false,
    );
    const r = validerDeplacement({ ...base, dejaEnfile: true, nouveauJour: "2026-12-25" });
    expect(r).toEqual({
      ok: false,
      raison: "Ce sujet est déjà écrit ou en cours : sa date ne se change plus",
    });
  });
  it("titre daté : 14 j acceptés, 15 j refusés", () => {
    const d = { ...base, sujet: { ...s, titreDate: true } };
    expect(validerDeplacement({ ...d, nouveauJour: "2027-01-04" }).ok).toBe(true);
    const r = validerDeplacement({ ...d, nouveauJour: "2027-01-05" });
    expect(r.ok).toBe(false);
  });
});

describe("avecDeplacement", () => {
  it("pose, puis retire quand la date d'origine revient", () => {
    const a = avecDeplacement({}, "C001", "2027-01-05", "2026-12-21");
    expect(a).toEqual({ C001: "2027-01-05" });
    expect(avecDeplacement(a, "C001", "2026-12-21", "2026-12-21")).toEqual({});
  });
  it("nettoie les ids absents du plan", () => {
    expect(
      avecDeplacement({ ZZZ: "2027-01-01" }, "C001", "2027-01-05", "2026-12-21", PLAN),
    ).toEqual({
      C001: "2027-01-05",
    });
  });
});

describe("sujetsLeJour", () => {
  it("compte les sujets du jour non enfilés", () => {
    const plan = appliquerJoursDeplaces(PLAN, new Map([["C003", "2026-12-21"]]));
    expect(sujetsLeJour(plan, "2026-12-21", AUCUN)).toBe(2);
    expect(sujetsLeJour(plan, "2026-12-21", new Set(["C001"]))).toBe(1);
  });
});
