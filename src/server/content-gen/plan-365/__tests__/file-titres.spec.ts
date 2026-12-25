import { describe, expect, it } from "vitest";
import { compterParEtat, construireFileTitres, type JobTitreVue } from "../file-titres";
import { TITRES_2027_PRIORITE } from "../titres-2027-donnees";
import type { SujetPlan365 } from "../types";

const s = (n: number, jour: string): SujetPlan365 => ({
  n,
  jourCible: jour,
  id: `C${n}`,
  question: `Titre ${n} ?`,
  motCle: `mot ${n}`,
  intention: "information",
  modele: "guide",
  cta: "diagnostic",
  cible: "PME",
  secteurSlug: null,
  activiteSlug: null,
  titreDate: false,
  prioritaire: true,
});
const job = (id: string, status: string, retryCount = 0): JobTitreVue => ({
  id: `j${id}`,
  idSujet: id,
  status,
  errorMessage: null,
  retryCount,
});

describe("file des titres (lecture seule)", () => {
  it("donne un état à chaque titre et ne modifie pas la liste", () => {
    const titres = [
      s(1, "2026-12-20"),
      s(2, "2026-12-01"),
      s(3, "2026-12-01"),
      s(4, "2026-12-01"),
      s(5, "2026-12-01"),
      s(6, "2026-12-01"),
    ];
    const copie = JSON.stringify(titres);
    const jobs = new Map<string, JobTitreVue>([
      ["C3", job("C3", "running")],
      ["C4", job("C4", "needs_review")],
      ["C5", job("C5", "published")],
      ["C6", job("C6", "quarantined_critical")],
    ]);
    const l = construireFileTitres({
      titres,
      jobsParSujet: jobs,
      maintenant: new Date("2026-12-10T10:00:00Z"),
    });
    expect(l.map((x) => x.etat)).toEqual([
      "a_faire",
      "reporte",
      "en_cours",
      "brouillon",
      "publie",
      "bloque",
    ]);
    expect(JSON.stringify(titres)).toBe(copie);
    expect(compterParEtat(l).publie).toBe(1);
  });
  it("la liste prioritaire compte 200 titres et commence par C496", () => {
    expect(TITRES_2027_PRIORITE).toHaveLength(200);
    expect(TITRES_2027_PRIORITE[0]!.id).toBe("C496");
  });
});

describe("file des titres : abandon de la chaîne et suspension", () => {
  it("abandon_chaine et suspendu sont bloqués avec leur raison, jamais « à faire »", () => {
    const jobs = new Map<string, JobTitreVue>([
      ["C1", { ...job("C1", "cancelled"), errorMessage: "plan365_suspendu : retour arrière" }],
      ["C2", { ...job("C2", "failed"), errorMessage: "chaine_abandon_plafond de coût" }],
    ]);
    const l = construireFileTitres({
      titres: [s(1, "2026-12-01"), s(2, "2026-12-01")],
      jobsParSujet: jobs,
      maintenant: new Date("2026-12-10T10:00:00Z"),
    });
    expect(l.map((x) => x.etat)).toEqual(["bloque", "bloque"]);
    expect(l[0]!.detail).toMatch(/suspendu/);
    expect(l[1]!.detail).toMatch(/abandonné par la chaîne/);
  });
});
