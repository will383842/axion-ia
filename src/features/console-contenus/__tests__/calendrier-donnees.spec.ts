import { describe, expect, it } from "vitest";
import type { SujetPlan365 } from "@/server/content-gen/plan-365/types";
import { construireCalendrier, joursEntre, type JobSujetVue } from "../calendrier-donnees";

function sujet(id: string, jourCible: string, modele = "guide"): SujetPlan365 {
  return {
    n: 1,
    jourCible,
    id,
    question: `Question ${id}`,
    motCle: "mot",
    intention: "information",
    modele,
    cta: "diagnostic",
    cible: "PME",
    secteurSlug: null,
    activiteSlug: null,
    titreDate: false,
  };
}

const AUCUN = new Map<string, JobSujetVue>();

describe("joursEntre", () => {
  it("bornes incluses, passage de mois et d'année", () => {
    expect(joursEntre("2026-12-30", "2027-01-02")).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });
  it("dates invalides ou inversées : liste vide", () => {
    expect(joursEntre("n'importe quoi", "2027-01-02")).toEqual([]);
    expect(joursEntre("2027-01-02", "2027-01-01")).toEqual([]);
  });
});

describe("construireCalendrier", () => {
  it("jour de Paris aux bords de minuit (hiver, UTC+1)", () => {
    const cal = construireCalendrier({
      debut: "2027-01-10",
      fin: "2027-01-12",
      articles: [
        // 23:30 UTC le 10 = 00:30 à Paris le 11
        {
          id: "a1",
          titre: "Minuit passé",
          publishedAt: new Date("2027-01-10T23:30:00Z"),
          isNews: false,
        },
        // 22:59 UTC le 10 = 23:59 à Paris le 10
        {
          id: "a2",
          titre: "Juste avant",
          publishedAt: new Date("2027-01-10T22:59:00Z"),
          isNews: false,
        },
      ],
      sujets: [],
      jobsParSujet: AUCUN,
    });
    expect(cal.find((j) => j.jour === "2027-01-10")?.elements.map((e) => e.cle)).toEqual(["a-a2"]);
    expect(cal.find((j) => j.jour === "2027-01-11")?.elements.map((e) => e.cle)).toEqual(["a-a1"]);
  });

  it("changement d'heure d'été (nuit du 28 au 29 mars 2026)", () => {
    const cal = construireCalendrier({
      debut: "2026-03-28",
      fin: "2026-03-30",
      articles: [
        // 22:30 UTC le 28 = 23:30 à Paris (hiver) le 28
        { id: "h", titre: "Avant", publishedAt: new Date("2026-03-28T22:30:00Z"), isNews: false },
        // 22:30 UTC le 29 = 00:30 à Paris (été) le 30
        { id: "e", titre: "Après", publishedAt: new Date("2026-03-29T22:30:00Z"), isNews: false },
      ],
      sujets: [],
      jobsParSujet: AUCUN,
    });
    expect(cal.find((j) => j.jour === "2026-03-28")?.elements[0]?.cle).toBe("a-h");
    expect(cal.find((j) => j.jour === "2026-03-30")?.elements[0]?.cle).toBe("a-e");
    expect(cal.find((j) => j.jour === "2026-03-29")?.elements).toEqual([]);
  });

  it("sujet sans job : prévu, clé s-<id>", () => {
    const cal = construireCalendrier({
      debut: "2027-01-05",
      fin: "2027-01-05",
      articles: [],
      sujets: [sujet("C035", "2027-01-05"), sujet("E01", "2027-01-05", "actualite")],
      jobsParSujet: AUCUN,
    });
    expect(cal[0]?.elements).toEqual([
      { cle: "s-C035", titre: "Question C035", famille: "guide", etat: "prevu" },
      { cle: "s-E01", titre: "Question E01", famille: "actualite", etat: "prevu" },
    ]);
  });

  it("sujet avec job : à relire (j-<jobId>), en cours (prévu), publié (rien de plus), échec (rien)", () => {
    const jobs = new Map<string, JobSujetVue>([
      ["A", { id: "job-a", status: "needs_review", reviewStatus: "pending" }],
      ["B", { id: "job-b", status: "generating_text", reviewStatus: null }],
      ["C", { id: "job-c", status: "published", reviewStatus: null }],
      ["D", { id: "job-d", status: "failed", reviewStatus: null }],
    ]);
    const cal = construireCalendrier({
      debut: "2027-01-05",
      fin: "2027-01-05",
      articles: [],
      sujets: ["A", "B", "C", "D"].map((i) => sujet(i, "2027-01-05")),
      jobsParSujet: jobs,
    });
    expect(cal[0]?.elements.map((e) => [e.cle, e.etat])).toEqual([
      ["j-job-a", "a_relire"],
      ["s-B", "prevu"],
    ]);
  });

  it("ignore ce qui sort de la fenêtre", () => {
    const cal = construireCalendrier({
      debut: "2027-01-05",
      fin: "2027-01-06",
      articles: [
        { id: "x", titre: "Hors", publishedAt: new Date("2027-02-01T10:00:00Z"), isNews: false },
      ],
      sujets: [sujet("Z", "2027-03-01")],
      jobsParSujet: AUCUN,
    });
    expect(cal.flatMap((j) => j.elements)).toEqual([]);
    expect(cal.map((j) => j.jour)).toEqual(["2027-01-05", "2027-01-06"]);
  });

  it("famille d'un article publié : actualité si isNews, ville si ancrage", () => {
    const cal = construireCalendrier({
      debut: "2027-01-05",
      fin: "2027-01-05",
      articles: [
        { id: "n", titre: "N", publishedAt: new Date("2027-01-05T10:00:00Z"), isNews: true },
        {
          id: "v",
          titre: "V",
          publishedAt: new Date("2027-01-05T11:00:00Z"),
          isNews: false,
          anchorVilleSlug: "lyon",
        },
        { id: "g", titre: "G", publishedAt: new Date("2027-01-05T12:00:00Z"), isNews: false },
      ],
      sujets: [],
      jobsParSujet: AUCUN,
    });
    expect(cal[0]?.elements.map((e) => e.famille)).toEqual(["actualite", "ville", "guide"]);
  });
});
