import { describe, expect, it } from "vitest";
import { VERSIONS_MAX, ajouterVersion, creerVersion, lireVersions } from "../versions";

const col = {
  qualityScore: 1,
  seoScore: 2,
  readabilityScore: 3,
  plagiarismScore: 4,
  doctrineCheckPassed: true,
  factCheckScore: 5,
  editorialScore: 6,
};
const date = new Date("2026-12-19T10:00:00Z");

describe("versions", () => {
  it("creerVersion retire versionsPrecedentes et judgeIssues, sans imbrication", () => {
    const v = creerVersion(
      { title: "T", versionsPrecedentes: [1], judgeIssues: ["x"] },
      col,
      "demande_modifications",
      date,
    );
    expect(v.sortie).toEqual({ title: "T" });
    expect(v.enregistreeLe).toBe(date.toISOString());
    expect(v.factCheckScore).toBe(5);
  });
  it("ajouterVersion borne à VERSIONS_MAX et garde la plus récente en tête", () => {
    let l = [] as ReturnType<typeof lireVersions>;
    for (let i = 0; i < VERSIONS_MAX + 2; i++) {
      l = ajouterVersion(l, creerVersion({ n: i }, col, "restauration", date));
    }
    expect(l).toHaveLength(VERSIONS_MAX);
    expect(l[0]!.sortie.n).toBe(VERSIONS_MAX + 1);
  });
  it("lireVersions écarte les entrées illisibles", () => {
    expect(lireVersions(null)).toEqual([]);
    expect(
      lireVersions({ versionsPrecedentes: [null, { enregistreeLe: "a", sortie: {} }, 3] }),
    ).toHaveLength(1);
  });
});
