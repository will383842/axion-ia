import { describe, expect, it } from "vitest";
import {
  detecterDoublonSujet,
  lirePageCitee,
  motifEcarteDoublon,
  pageCiteeDe,
  suffixePage,
  type ContenuExistant,
} from "../garde-doublon-sujet";

const TITRE = "Alpha beta gamma delta epsilon";
const detecter = (e: ContenuExistant, motCle?: string) => {
  const d = detecterDoublonSujet({ titre: TITRE, ...(motCle ? { motCle } : {}) }, [e]);
  if (!d) throw new Error("doublon attendu");
  return d;
};

describe("page citée par un doublon", () => {
  it("FAQ : slug vide jamais lu par les règles, slugReel affiché", () => {
    const e: ContenuExistant = {
      titre: "Autre titre sans rapport",
      slug: "",
      slugReel: "zeta-theta",
      source: "publie",
      genre: "faq",
    };
    expect(
      detecterDoublonSujet({ titre: "Sujet distinct ici", motCle: "zeta theta" }, [e]),
    ).toBeNull();
    const d = detecter({ ...e, titre: TITRE });
    expect(d.regle).not.toBe("mot_cle_dans_slug");
    expect(d.detail).toContain("zeta-theta");
  });

  it("écriture puis lecture du repère identiques (article et FAQ)", () => {
    const art = detecter({ titre: TITRE, slug: "mon-article", source: "publie" });
    expect(lirePageCitee(motifEcarteDoublon(art, "avant publication"))).toEqual({
      genre: "article",
      slug: "mon-article",
    });
    const faq = detecter({
      titre: TITRE,
      slug: "",
      slugReel: "ma-faq",
      source: "publie",
      genre: "faq",
    });
    expect(lirePageCitee(motifEcarteDoublon(faq, "x"))).toEqual({ genre: "faq", slug: "ma-faq" });
    expect(suffixePage(pageCiteeDe(faq))).toBe(" [page=faq:ma-faq]");
  });

  it("titre de 600 caractères : au plus 500, repère intact", () => {
    const d = detecter({ titre: TITRE, slug: "mon-article", source: "publie" });
    const long = { ...d, detail: "x".repeat(600) };
    const m = motifEcarteDoublon(long, "avant publication");
    expect(m.length).toBeLessThanOrEqual(500);
    expect(lirePageCitee(m)).toEqual({ genre: "article", slug: "mon-article" });
  });

  it("glossaire, guide, job en file : pas de repère", () => {
    for (const genre of ["glossaire", "guide"] as const) {
      const d = detecter({ titre: TITRE, slug: "", slugReel: "s", source: "publie", genre });
      expect(pageCiteeDe(d)).toBeNull();
      expect(motifEcarteDoublon(d, "x")).not.toContain("[page=");
    }
    const f = detecter({ titre: TITRE, slug: "abc", source: "en_file" });
    expect(pageCiteeDe(f)).toBeNull();
    expect(motifEcarteDoublon(f, "x")).not.toContain("[page=");
  });

  it("motif sans repère : null", () => {
    expect(lirePageCitee("plan365_doublon_publie: x : y")).toBeNull();
    expect(lirePageCitee("plan365_doublon_publie: x [page=faq:Bad Slug]")).toBeNull();
  });
});
