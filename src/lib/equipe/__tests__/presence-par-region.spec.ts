import { describe, expect, it } from "vitest";
import {
  composerPresenceRegions,
  regionsPresentes,
  type MembreRegion,
} from "../presence-par-region";

const m = (slug: string, dep: string | null, extra: Partial<MembreRegion> = {}): MembreRegion => ({
  slug,
  category: "apporteur",
  showOnMap: true,
  firstName: slug,
  departmentCode: dep,
  afficherVille: false,
  citySlug: null,
  locationLabel: null,
  ...extra,
});

describe("composerPresenceRegions", () => {
  it("aucun membre : 13 régions, toutes « place libre », aucune personne", () => {
    const p = composerPresenceRegions([]);
    expect(p).toHaveLength(13);
    expect(regionsPresentes(p)).toBe(0);
    expect(p.every((r) => r.personnes.length === 0)).toBe(true);
  });

  it("deux apporteurs en Isère et Rhône : Auvergne-Rhône-Alpes présente 2 personnes", () => {
    const p = composerPresenceRegions([m("ana", "38"), m("luc", "69")]);
    const ara = p.find((r) => r.nom === "Auvergne-Rhône-Alpes");
    expect(ara?.presents).toBe(2);
    expect(ara?.personnes.map((x) => x.prenom)).toEqual(["ana", "luc"]);
    expect(regionsPresentes(p)).toBe(1);
  });

  it("une fiche hors carte (showOnMap faux) ne colore pas sa région : même règle que le hub", () => {
    const p = composerPresenceRegions([m("ana", "38", { showOnMap: false })]);
    expect(regionsPresentes(p)).toBe(0);
  });

  it("toutes catégories comptent, comme sur la carte du hub ; le dirigeant et les identités réservées jamais", () => {
    const p = composerPresenceRegions([m("ana", "38"), m("williams", "69"), m("manon", "69")]);
    expect(p.find((r) => r.nom === "Auvergne-Rhône-Alpes")?.presents).toBe(1);
  });

  it("département absent ou inconnu : ignoré", () => {
    const p = composerPresenceRegions([m("b", null), m("c", "zz")]);
    expect(regionsPresentes(p)).toBe(0);
  });

  it("la ville n'est publique que si la personne l'a choisie", () => {
    const p = composerPresenceRegions([
      m("ana", "38", { afficherVille: false }),
      m("luc", "69", { afficherVille: true, citySlug: "lyon" }),
    ]);
    const ara = p.find((r) => r.nom === "Auvergne-Rhône-Alpes");
    expect(ara?.personnes[0]?.ville).toBeNull();
    expect(ara?.personnes[1]?.ville).toBe("Lyon");
  });

  it("chaque région porte une position sur la carte", () => {
    const p = composerPresenceRegions([]);
    expect(p.every((r) => r.x !== null && r.y !== null)).toBe(true);
  });
});
