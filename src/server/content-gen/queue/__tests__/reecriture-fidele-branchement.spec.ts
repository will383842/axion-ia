import { describe, expect, it, vi } from "vitest";
import {
  clesPhotoDuBrouillon,
  photoDeLaSortie,
  resoudrePhoto,
  resoudreSujet,
  sujetDeLaReecriture,
} from "../reecriture-fidele";
import { contexteDuBrouillon } from "../contexte-brouillon";
import { brouillonDepuisSortie, reprendreBrouillon } from "../reprise-et-budget";
import type { GeneratorOutput } from "@/server/content-gen/generators/types";

const PHOTO = {
  heroImageAssetId: null,
  heroImageFilePath: "https://images.unsplash.com/photo-1",
  heroImageAlt: "Équipe en formation",
  heroImageSource: "unsplash",
  heroImagePhotographerName: "Jeanne",
  heroImagePhotographerUrl: "https://unsplash.com/@jeanne",
};

describe("F129 sujet d'une réécriture : ordre et types", () => {
  it.each(["comparison", "faq_standalone", "blog_from_title", "blog_from_keywords"])(
    "%s : contexte rangé > mot-clé du job > primaryKeyword de la sortie > titre ; vide = absent",
    (type) => {
      const prev = {
        title: "Le titre",
        primaryKeyword: "mot de la sortie",
        contexteGeneration: { resolvedKeyword: "mot du contexte" },
      };
      expect(sujetDeLaReecriture(type, { primaryKeyword: "mot du job" }, prev).motCle).toBe(
        "mot du contexte",
      );
      const sansCtx = { title: "Le titre", primaryKeyword: "mot de la sortie" };
      expect(sujetDeLaReecriture(type, { primaryKeyword: "mot du job" }, sansCtx).motCle).toBe(
        "mot du job",
      );
      expect(sujetDeLaReecriture(type, { primaryKeyword: "" }, sansCtx).motCle).toBe(
        "mot de la sortie",
      );
      expect(
        sujetDeLaReecriture(type, {}, { title: "Le titre", primaryKeyword: "  " }).motCle,
      ).toBe("Le titre");
      expect(
        sujetDeLaReecriture(
          type,
          {},
          { title: "Le titre", contexteGeneration: { resolvedKeyword: "" } },
        ).motCle,
      ).toBe("Le titre");
    },
  );
});

const sortie = (extra: Record<string, unknown> = {}) =>
  ({ title: "Titre", bodyHtml: "<p>x</p>", ...extra }) as unknown as GeneratorOutput;

function ports() {
  const selectionner = vi.fn(async () => ({ term: "mot tiré" }));
  const chercher = vi.fn(async () => ({ url: "/cherchee.jpg", alt: "a", source: "image-bank" }));
  const lireArticle = vi.fn(async () => null);
  return { selectionner, chercher, lireArticle };
}

const sujet = (p: ReturnType<typeof ports>, o: Record<string, unknown>) =>
  resoudreSujet({
    contentType: "blog_article",
    inputPayload: {},
    prevOutput: null,
    reecriture: false,
    contexteRepris: null,
    estRefreshSansSujet: () => false,
    selectionner: p.selectionner,
    ...o,
  } as never);

const photo = (p: ReturnType<typeof ports>, o: Record<string, unknown>) =>
  resoudrePhoto({
    heroFromRss: false,
    reecriture: false,
    reprise: false,
    prevOutput: null,
    refreshArticleId: undefined,
    heroKeyword: "mot",
    titre: "Titre",
    lireArticle: p.lireArticle,
    chercher: p.chercher,
    ...o,
  } as never);

describe("F129 branchement : sélecteur et recherche de photo", () => {
  it("première génération : 1 appel du sélecteur, 1 recherche de photo", async () => {
    const p = ports();
    const s = await sujet(p, {});
    const h = await photo(p, {});
    expect(p.selectionner).toHaveBeenCalledTimes(1);
    expect(s.selected).toEqual({ term: "mot tiré" });
    expect(p.chercher).toHaveBeenCalledTimes(1);
    expect(h.reprise).toBeNull();
  });

  it("réécriture : 0 appel du sélecteur, 0 recherche, même photo", async () => {
    const p = ports();
    const prev = {
      title: "T",
      ...PHOTO,
      contexteGeneration: {
        resolvedKeyword: "formation ia lyon",
        targetSearchIntent: "commercial",
      },
    };
    const s = await sujet(p, { reecriture: true, prevOutput: prev });
    const h = await photo(p, { reecriture: true, prevOutput: prev });
    expect(p.selectionner).not.toHaveBeenCalled();
    expect(p.chercher).not.toHaveBeenCalled();
    expect(s.resolvedKeyword).toBe("formation ia lyon");
    expect(s.intentRepris).toBe("commercial");
    expect(h.reprise?.url).toBe(PHOTO.heroImageFilePath);
  });

  it("réécriture sans mot-clé ni contexte : titre, sélecteur jamais appelé; primaryKeyword vide ignoré", async () => {
    const p = ports();
    const s = await sujet(p, {
      reecriture: true,
      inputPayload: { primaryKeyword: "" },
      prevOutput: { title: "Le titre" },
    });
    expect(s.resolvedKeyword).toBe("Le titre");
    expect(p.selectionner).not.toHaveBeenCalled();
  });

  it("refresh : 0 sélecteur, 0 recherche (photo de l'article reprise)", async () => {
    const p = ports();
    p.lireArticle.mockResolvedValue({
      featuredImage: "/banque/x.jpg",
      featuredImageAltFr: null,
    } as never);
    const s = await sujet(p, { inputPayload: { primaryKeyword: "mot", refreshArticleId: "a1" } });
    const h = await photo(p, { refreshArticleId: "a1" });
    expect(p.selectionner).not.toHaveBeenCalled();
    expect(p.chercher).not.toHaveBeenCalled();
    expect(s.resolvedKeyword).toBe("mot");
    expect(h.reprise?.alt).toBe("Illustration : Titre");
  });

  it("refresh sans sujet : échec net, sélecteur non appelé", async () => {
    const p = ports();
    const s = await sujet(p, { estRefreshSansSujet: () => true });
    expect(s.refreshSansSujet).toBe(true);
    expect(p.selectionner).not.toHaveBeenCalled();
  });

  it("blog_from_rss : jamais de sélecteur", async () => {
    const p = ports();
    await sujet(p, { contentType: "blog_from_rss" });
    expect(p.selectionner).not.toHaveBeenCalled();
  });

  it("deux réécritures successives : même sujet, même photo, aucun appel", async () => {
    const p = ports();
    let prev: Record<string, unknown> = {
      title: "T",
      primaryKeyword: "p",
      ...PHOTO,
      contexteGeneration: { resolvedKeyword: "sujet fixe" },
    };
    for (let i = 0; i < 2; i++) {
      const s = await sujet(p, { reecriture: true, prevOutput: prev });
      const h = await photo(p, { reecriture: true, prevOutput: prev });
      expect(s.resolvedKeyword).toBe("sujet fixe");
      expect(h.reprise?.url).toBe(PHOTO.heroImageFilePath);
      // sortie de la réécriture : nouveau texte, photo et contexte réécrits comme le fait le worker
      prev = {
        ...JSON.parse(JSON.stringify(sortie({ title: `T${i}` }))),
        ...clesPhotoDuBrouillon(h.reprise),
        contexteGeneration: { resolvedKeyword: s.resolvedKeyword },
      };
    }
    expect(p.selectionner).not.toHaveBeenCalled();
    expect(p.chercher).not.toHaveBeenCalled();
  });

  it("reprise après plafond Claude : brouillon avec photo, aucune recherche ni réservation", async () => {
    const p = ports();
    const reprise = photoDeLaSortie({ ...PHOTO });
    const brouillon = brouillonDepuisSortie(
      sortie(),
      { resolvedKeyword: "sujet fixe", targetSearchIntent: "commercial" },
      clesPhotoDuBrouillon(reprise),
    );
    // la reprise n'a plus de judgeIssues : improvementFeedback absent
    const sortieRepriseOk = reprendreBrouillon(brouillon, undefined);
    expect(sortieRepriseOk).not.toBeNull();
    const ctx = contexteDuBrouillon(brouillon);
    const s = await sujet(p, { prevOutput: brouillon, contexteRepris: ctx });
    const h = await photo(p, { reprise: true, prevOutput: brouillon });
    expect(s.resolvedKeyword).toBe("sujet fixe");
    expect(p.selectionner).not.toHaveBeenCalled();
    expect(p.chercher).not.toHaveBeenCalled();
    expect(h.reprise).toEqual(reprise);
  });

  it("première génération arrêtée par le plafond : la photo trouvée est reprise, pas recherchée", async () => {
    const p = ports();
    const trouvee = {
      source: "unsplash" as const,
      url: "https://images.unsplash.com/photo-2",
      alt: "Réunion d'équipe",
      assetId: null,
      photographerName: "Paul",
      photographerUrl: "https://unsplash.com/@paul",
    };
    const brouillon = brouillonDepuisSortie(
      sortie(),
      { resolvedKeyword: "k" },
      clesPhotoDuBrouillon(trouvee),
    );
    const h = await photo(p, { reprise: true, prevOutput: brouillon });
    expect(p.chercher).not.toHaveBeenCalled();
    expect(h.reprise).toEqual(trouvee);
  });

  it("refreshArticleId vide : aucune lecture d'article", async () => {
    const p = ports();
    await photo(p, { refreshArticleId: "" });
    expect(p.lireArticle).not.toHaveBeenCalled();
    expect(p.chercher).toHaveBeenCalledTimes(1);
  });

  it("brouillon de première génération (sans photo) : la reprise cherche 1 photo", async () => {
    const p = ports();
    const brouillon = brouillonDepuisSortie(sortie(), { resolvedKeyword: "k" });
    await photo(p, { reprise: true, prevOutput: brouillon });
    expect(p.chercher).toHaveBeenCalledTimes(1);
  });
});
